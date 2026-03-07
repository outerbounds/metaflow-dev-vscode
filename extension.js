const vscode = require('vscode');
const path = require('path');

let sharedTerminal = null;

/**
 * Resolves the Python executable to use, in priority order:
 *  1. metaflow.pythonPath setting (explicit user override)
 *  2. VS Code Python extension's active interpreter
 *  3. 'python' (system fallback)
 */
async function resolvePythonPath() {
  // 1. Explicit setting
  const cfg = vscode.workspace.getConfiguration('metaflow');
  const explicit = cfg.get('pythonPath');
  if (explicit && explicit.trim()) return explicit.trim();

  // 2. VS Code Python extension interpreter
  try {
    const pyExt = vscode.extensions.getExtension('ms-python.python');
    if (pyExt) {
      if (!pyExt.isActive) await pyExt.activate();
      // pythonPath API works across Python extension versions
      const details = pyExt.exports?.settings?.getExecutionDetails?.();
      if (details?.execCommand?.[0]) return details.execCommand[0];
    }
  } catch (_) {
    // Python extension not available or API changed — fall through
  }

  // 3. Fallback
  return 'python';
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

  const pythonExe = await resolvePythonPath();

  let command = '';
  if (scriptName == 'spin_func')
    command = `"${pythonExe}" "${filePath}" spin ${funcName}`;
  else
    command = `"${pythonExe}" "${filePath}" run`;

  // Build terminal env: inject metadata service vars if serviceUrl is configured
  const serviceUrl = vscode.workspace.getConfiguration('metaflow').get('serviceUrl');
  const terminalEnv = {};
  if (serviceUrl && serviceUrl.trim()) {
    terminalEnv['METAFLOW_DEFAULT_METADATA'] = 'service';
    terminalEnv['METAFLOW_SERVICE_URL'] = serviceUrl.trim();
  }

  // Reuse or create a single shared terminal (recreate if env changed)
  const needsNewTerminal =
    !sharedTerminal ||
    sharedTerminal.exitStatus !== undefined ||
    sharedTerminal._metaflowServiceUrl !== (serviceUrl || '');

  if (needsNewTerminal) {
    if (sharedTerminal) sharedTerminal.dispose();
    sharedTerminal = vscode.window.createTerminal({
      name: 'Metaflow Runner',
      env: Object.keys(terminalEnv).length ? terminalEnv : undefined
    });
    sharedTerminal._metaflowServiceUrl = serviceUrl || '';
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

function activate(context) {
  const runCmd = vscode.commands.registerCommand(
    'extension.runPythonFunction',
    () => runPythonCommand('run_func')
  );

  const spinCmd = vscode.commands.registerCommand(
    'extension.spinPythonFunction',
    () => runPythonCommand('spin_func')
  );

  context.subscriptions.push(runCmd, spinCmd);
}

function deactivate() {
  if (sharedTerminal) {
    sharedTerminal.dispose();
    sharedTerminal = null;
  }
}

module.exports = { activate, deactivate };
