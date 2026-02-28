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

async function generateDebugConfig() {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders) {
    vscode.window.showErrorMessage("No workspace opened. Please open a folder to generate the debug configuration.");
    return;
  }

  const launchConfig = vscode.workspace.getConfiguration('launch', workspaceFolders[0].uri);
  const existingConfigs = launchConfig.get('configurations') || [];

  const metaflowConfigName = "Metaflow Debug";
  const hasConfig = existingConfigs.some(config => config.name === metaflowConfigName);

  if (hasConfig) {
    vscode.window.showInformationMessage("Metaflow Debug configuration already exists in launch.json.");
    return;
  }

  const newConfig = {
    name: metaflowConfigName,
    type: "python",
    request: "launch",
    program: "${file}",
    args: [
      "run",
      "--max-workers",
      "1"
    ],
    subProcess: true,
    console: "integratedTerminal"
  };

  existingConfigs.push(newConfig);

  await launchConfig.update('configurations', existingConfigs, vscode.ConfigurationTarget.WorkspaceFolder);
  vscode.window.showInformationMessage("Metaflow Debug configuration has been added to launch.json.");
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

  const genConfigCmd = vscode.commands.registerCommand(
    'extension.generateDebugConfig',
    () => generateDebugConfig()
  );

  const provider = vscode.debug.registerDebugConfigurationProvider('python', {
    provideDebugConfigurations(folder, token) {
      return [
        {
          name: "Metaflow Debug",
          type: "python",
          request: "launch",
          program: "${file}",
          args: [
            "run",
            "--max-workers",
            "1"
          ],
          subProcess: true,
          console: "integratedTerminal"
        }
      ];
    }
  });

  context.subscriptions.push(runCmd, spinCmd, genConfigCmd, provider);
}

function deactivate() {
  if (sharedTerminal) {
    sharedTerminal.dispose();
    sharedTerminal = null;
  }
}

module.exports = { activate, deactivate };
