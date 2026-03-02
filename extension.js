const vscode = require('vscode');
const path = require('path');
const { spawn } = require('child_process');

let sharedTerminal = null;

/**
 * Tree Data Provider for Metaflow Steps
 */
class MetaflowTreeProvider {
  constructor() {
    this._onDidChangeTreeData = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChangeTreeData.event;
    this.steps = [];
  }

  refresh() {
    const editor = vscode.window.activeTextEditor;
    if (!editor || !editor.document.fileName.endsWith('.py')) {
      this.steps = [];
      this._onDidChangeTreeData.fire();
      return;
    }

    const pythonPath = vscode.workspace.getConfiguration('python').get('defaultInterpreterPath') || 'python';
    const parserPath = path.join(__dirname, 'parser.py');
    const filePath = editor.document.fileName;

    const pyParser = spawn(pythonPath, [parserPath, filePath]);
    let output = '';

    pyParser.stdout.on('data', (data) => {
      output += data.toString();
    });

    pyParser.stderr.on('data', (data) => {
      console.error(`Parser error: ${data}`);
    });

    pyParser.on('close', (code) => {
      if (code === 0) {
        try {
          this.steps = JSON.parse(output);
          this._onDidChangeTreeData.fire();
        } catch (e) {
          console.error('Failed to parse JSON output from Python script', e);
        }
      }
    });
  }

  getTreeItem(element) {
    const treeItem = new vscode.TreeItem(element.name);
    treeItem.description = element.type;
    treeItem.tooltip = `${element.name} (${element.type})`;
    treeItem.command = {
      command: 'metaflow.goToStep',
      title: 'Go to Step',
      arguments: [element.line],
    };

    // Set icons based on step type
    switch (element.type) {
      case 'linear':
        treeItem.iconPath = new vscode.ThemeIcon('arrow-right');
        break;
      case 'split':
        treeItem.iconPath = new vscode.ThemeIcon('git-branch');
        break;
      case 'foreach':
        treeItem.iconPath = new vscode.ThemeIcon('repo-forked');
        break;
      case 'join':
        treeItem.iconPath = new vscode.ThemeIcon('git-merge');
        break;
      default:
        treeItem.iconPath = new vscode.ThemeIcon('circle-outline');
    }

    return treeItem;
  }

  getChildren() {
    return Promise.resolve(this.steps);
  }
}

/**
 * Core function to detect the current Python function name and run a script.
 */
async function runPythonCommand(scriptName) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;

  const doc = editor.document;
  await doc.save();

  const cursorLine = editor.selection.active.line;

  // Find the nearest "def"/"async def" above cursor
  let funcName = null;
  for (let i = cursorLine; i >= 0; i--) {
    const lineText = doc.lineAt(i).text.trim();
    const match = lineText.match(/^(?:async\s+def|def)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/);
    if (match) {
      funcName = match[1];
      break;
    }
  }

  if (!funcName) {
    vscode.window.showErrorMessage("No enclosing Python function found.");
    return;
  }

  const filePath = doc.fileName;
  const fileDir = path.dirname(filePath);

  let command = '';
  if (scriptName == 'spin_func')
    command = `python ${filePath} spin ${funcName}`;
  else
    command = `python ${filePath} run`;

  // Reuse or create a single shared terminal
  if (!sharedTerminal || sharedTerminal.exitStatus !== undefined) {
    sharedTerminal = vscode.window.createTerminal('Metaflow Runner');
  }

  sharedTerminal.show();
  sharedTerminal.sendText(`cd "${fileDir}"`);
  sharedTerminal.sendText(command);
}

function activate(context) {
  const treeProvider = new MetaflowTreeProvider();
  vscode.window.registerTreeDataProvider('metaflow.stepOutline', treeProvider);

  const runCmd = vscode.commands.registerCommand(
    'extension.runPythonFunction',
    () => runPythonCommand('run_func')
  );

  const spinCmd = vscode.commands.registerCommand(
    'extension.spinPythonFunction',
    () => runPythonCommand('spin_func')
  );

  const goToStepCmd = vscode.commands.registerCommand(
    'metaflow.goToStep',
    (line) => {
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        const position = new vscode.Position(line - 1, 0);
        editor.selection = new vscode.Selection(position, position);
        editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
      }
    }
  );

  const refreshCmd = vscode.commands.registerCommand('metaflow.refreshEntry', () => treeProvider.refresh());

  // Auto-refresh logic
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(() => treeProvider.refresh()),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (doc.fileName.endsWith('.py')) {
        treeProvider.refresh();
      }
    })
  );

  // Debounced refresh on text change (optional but good)
  let debounceTimer;
  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document === vscode.window.activeTextEditor?.document && e.document.fileName.endsWith('.py')) {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => treeProvider.refresh(), 1000);
      }
    })
  );

  context.subscriptions.push(runCmd, spinCmd, goToStepCmd, refreshCmd);

  // Initial refresh
  treeProvider.refresh();
}

function deactivate() {
  if (sharedTerminal) {
    sharedTerminal.dispose();
    sharedTerminal = null;
  }
}

module.exports = { activate, deactivate };
