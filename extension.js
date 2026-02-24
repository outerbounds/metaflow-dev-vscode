const vscode = require('vscode');
const path = require('path');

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

  /*
  vscode.window.showInformationMessage(
    `${scriptName.toUpperCase()}: ${funcName} from ${path.basename(filePath)}`
  );
  */
}

/**
 * Runs spin for a specific step name, invoked from the CodeLens button.
 */
async function spinStep(stepName, filePath) {
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
  await doc.save();
  const fileDir = path.dirname(filePath);
  if (!sharedTerminal || sharedTerminal.exitStatus !== undefined) {
    sharedTerminal = vscode.window.createTerminal('Metaflow Runner');
  }
  sharedTerminal.show();
  sharedTerminal.sendText(`cd "${fileDir}"`);
  sharedTerminal.sendText(`python ${filePath} spin ${stepName}`);
}

/**
 * Scans the document and places a "⟳ Spin" CodeLens above every @step method.
 */
class MetaflowCodeLensProvider {
  provideCodeLenses(document) {
    const codeLenses = [];
    const { lineCount } = document;

    for (let i = 0; i < lineCount; i++) {
      if (document.lineAt(i).text.trim() !== '@step') continue;

      // Look past other decorators/blanks/comments to find the def line
      for (let j = i + 1; j < lineCount && j <= i + 10; j++) {
        const nextText = document.lineAt(j).text.trim();
        if (nextText === '' || nextText.startsWith('#') || nextText.startsWith('@')) continue;

        const match = nextText.match(/^(?:async\s+)?def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/);
        if (match) {
          codeLenses.push(new vscode.CodeLens(new vscode.Range(j, 0, j, 0), {
            title: '⟳ Spin',
            command: 'extension.spinStep',
            arguments: [match[1], document.fileName]
          }));
        }
        break;
      }
    }

    return codeLenses;
  }
}

function activate(context) {
  const runCmd = vscode.commands.registerCommand(
    'extension.runPythonFunction',
    () => runPythonCommand('run_func')
  );

  const spinCmd = vscode.commands.registerCommand(
    'extension.spinPythonFunction',
    () => runPythonCommand('spin_func')
  );

  const spinStepCmd = vscode.commands.registerCommand(
    'extension.spinStep',
    (stepName, filePath) => spinStep(stepName, filePath)
  );

  const codeLensProvider = vscode.languages.registerCodeLensProvider(
    { language: 'python', scheme: 'file' },
    new MetaflowCodeLensProvider()
  );

  context.subscriptions.push(runCmd, spinCmd, spinStepCmd, codeLensProvider);
}

function deactivate() {
  if (sharedTerminal) {
    sharedTerminal.dispose();
    sharedTerminal = null;
  }
}

module.exports = { activate, deactivate };
