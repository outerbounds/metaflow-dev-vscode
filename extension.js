const vscode = require('vscode');
const path = require('path');
const cp = require('child_process');
const fs = require('fs');

let sharedTerminal = null;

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
    vscode.window.showErrorMessage('No enclosing Python function found.');
    return;
  }

  const filePath = doc.fileName;
  const fileDir = path.dirname(filePath);

  let command = '';
  if (scriptName === 'spin_func')
    command = `python "${filePath}" spin ${funcName}`;
  else
    command = `python "${filePath}" run`;

  // Reuse or create a single shared terminal
  if (!sharedTerminal || sharedTerminal.exitStatus !== undefined) {
    sharedTerminal = vscode.window.createTerminal('Metaflow Runner');
  }

  sharedTerminal.show();
  sharedTerminal.sendText(`cd "${fileDir}"`);
  sharedTerminal.sendText(command);
}

// ---------------------------------------------------------------------------
// DAG WebView
// ---------------------------------------------------------------------------

let dagPanel = null;
let dagWatcher = null;

/**
 * Runs dag_parser.py for the given file and returns { steps, edges, error }.
 */
function parseDag(filePath, extensionPath) {
  return new Promise((resolve) => {
    const parserScript = path.join(extensionPath, 'dag_parser.py');
    const proc = cp.spawn('python', [parserScript, filePath]);

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (d) => { stdout += d.toString(); });
    proc.stderr.on('data', (d) => { stderr += d.toString(); });

    proc.on('close', () => {
      try {
        resolve(JSON.parse(stdout));
      } catch (_) {
        resolve({ steps: [], edges: [], error: stderr || 'Failed to parse DAG output.' });
      }
    });

    proc.on('error', (err) => {
      resolve({ steps: [], edges: [], error: `Could not start Python: ${err.message}` });
    });
  });
}

/**
 * Loads dag_webview.html from the media folder.
 */
function getWebviewContent(extensionUri) {
  const htmlPath = path.join(extensionUri.fsPath, 'media', 'dag_webview.html');
  return fs.readFileSync(htmlPath, 'utf8');
}

/**
 * Navigates the active editor cursor to the def line of the given step.
 */
async function navigateToStep(stepName) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;

  const lines = editor.document.getText().split('\n');
  const re = new RegExp(`^\\s*(?:async\\s+)?def\\s+${stepName}\\s*\\(`);

  for (let i = 0; i < lines.length; i++) {
    if (re.test(lines[i])) {
      const pos = new vscode.Position(i, 0);
      editor.selection = new vscode.Selection(pos, pos);
      editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
      return;
    }
  }
  vscode.window.showWarningMessage(`Step "${stepName}" not found in the current file.`);
}

/**
 * Command: Open (or refresh) the Metaflow DAG WebView panel.
 */
async function showDagView(context) {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== 'python') {
    vscode.window.showErrorMessage('Please open a Metaflow Python flow file first.');
    return;
  }

  const filePath = editor.document.fileName;

  // Create the panel if it doesn't exist, otherwise reveal it
  if (!dagPanel) {
    dagPanel = vscode.window.createWebviewPanel(
      'metaflowDag',
      'Metaflow DAG',
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')],
        retainContextWhenHidden: true,
      }
    );

    dagPanel.webview.html = getWebviewContent(context.extensionUri);

    // Node click → navigate to step in editor
    dagPanel.webview.onDidReceiveMessage(
      (msg) => {
        if (msg.command === 'navigateToStep') {
          navigateToStep(msg.step);
        }
      },
      undefined,
      context.subscriptions
    );

    dagPanel.onDidDispose(() => {
      dagPanel = null;
      if (dagWatcher) { dagWatcher.dispose(); dagWatcher = null; }
    }, null, context.subscriptions);
  } else {
    dagPanel.reveal(vscode.ViewColumn.Beside);
  }

  // Initial render
  const dagData = await parseDag(filePath, context.extensionPath);
  dagData.fileName = path.basename(filePath);
  dagPanel.webview.postMessage({ command: 'renderDag', data: dagData });

  // Live-refresh on every save of this file
  if (dagWatcher) { dagWatcher.dispose(); }
  dagWatcher = vscode.workspace.onDidSaveTextDocument(async (savedDoc) => {
    if (savedDoc.fileName === filePath && dagPanel) {
      const refreshed = await parseDag(savedDoc.fileName, context.extensionPath);
      refreshed.fileName = path.basename(savedDoc.fileName);
      dagPanel.webview.postMessage({ command: 'renderDag', data: refreshed });
    }
  });
  context.subscriptions.push(dagWatcher);
}

// ---------------------------------------------------------------------------
// Extension lifecycle
// ---------------------------------------------------------------------------

function activate(context) {
  const runCmd = vscode.commands.registerCommand(
    'extension.runPythonFunction',
    () => runPythonCommand('run_func')
  );

  const spinCmd = vscode.commands.registerCommand(
    'extension.spinPythonFunction',
    () => runPythonCommand('spin_func')
  );

  const dagCmd = vscode.commands.registerCommand(
    'extension.showDagView',
    () => showDagView(context)
  );

  context.subscriptions.push(runCmd, spinCmd, dagCmd);
}

function deactivate() {
  if (sharedTerminal) { sharedTerminal.dispose(); sharedTerminal = null; }
  if (dagPanel) { dagPanel.dispose(); dagPanel = null; }
}

module.exports = { activate, deactivate };
