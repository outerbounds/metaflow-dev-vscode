const vscode = require('vscode');
const path = require('path');
const { spawn, execFile } = require('child_process');
const readline = require('readline');

let sharedTerminal = null;

// Analysis server state
let serverProcess = null;
let pendingRequests = new Map(); // id → { resolve, reject, timer }
let requestCounter = 0;
let diagnosticsEnabled = false;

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
 * Resolves the Python path for the analysis server, in priority order:
 *  1. metaflow.pythonPath setting (extension-specific override)
 *  2. python.pythonPath setting (deprecated VS Code setting, still widely set)
 *  3. ms-python extension API
 *  4. python3 in PATH
 *  5. python in PATH
 */
async function resolvePythonPathForServer() {
  // 1. metaflow.pythonPath
  const mfCfg = vscode.workspace.getConfiguration('metaflow');
  const mfPath = mfCfg.get('pythonPath');
  if (mfPath && mfPath.trim()) return mfPath.trim();

  // 2. python.pythonPath (deprecated VS Code setting)
  const pyCfg = vscode.workspace.getConfiguration('python');
  const pyPath = pyCfg.get('pythonPath');
  if (pyPath && pyPath.trim() && pyPath.trim() !== 'python') return pyPath.trim();

  // 3. VS Code Python extension API
  try {
    const pyExt = vscode.extensions.getExtension('ms-python.python');
    if (pyExt) {
      if (!pyExt.isActive) await pyExt.activate();
      const details = pyExt.exports?.settings?.getExecutionDetails?.();
      if (details?.execCommand?.[0]) return details.execCommand[0];
    }
  } catch (_) {}

  // 4. python3 / python in PATH
  return new Promise((resolve) => {
    execFile('python3', ['--version'], (err) => {
      resolve(err ? 'python' : 'python3');
    });
  });
}

function startServer(pythonPath, context) {
  const serverScript = path.join(context.extensionPath, 'server', 'analyzer.py');
  serverProcess = spawn(pythonPath, [serverScript], {
    stdio: ['pipe', 'pipe', 'pipe']
  });

  const rl = readline.createInterface({ input: serverProcess.stdout });
  rl.on('line', (line) => {
    try {
      const msg = JSON.parse(line);
      const pending = pendingRequests.get(msg.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingRequests.delete(msg.id);
      if (msg.error) pending.reject(new Error(msg.error));
      else pending.resolve(msg.diagnostics);
    } catch (e) { /* malformed line, ignore */ }
  });

  serverProcess.stderr.on('data', (data) => {
    console.error('[metaflow-server]', data.toString());
  });

  serverProcess.on('exit', (code) => {
    serverProcess = null;
    if (code !== 0 && diagnosticsEnabled) {
      setTimeout(() => startServer(pythonPath, context), 2000);
    }
  });
}

function analyzeDocument(document) {
  if (!serverProcess || document.languageId !== 'python') return Promise.resolve([]);
  return new Promise((resolve, reject) => {
    const id = `req-${++requestCounter}`;
    const timer = setTimeout(() => {
      pendingRequests.delete(id);
      reject(new Error('Analysis timeout'));
    }, 5000);
    pendingRequests.set(id, { resolve, reject, timer });
    const msg = JSON.stringify({
      id,
      method: 'analyze',
      params: { uri: document.uri.toString(), text: document.getText() }
    });
    serverProcess.stdin.write(msg + '\n');
  });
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

  /*
  vscode.window.showInformationMessage(
    `${scriptName.toUpperCase()}: ${funcName} from ${path.basename(filePath)}`
  );
  */
}

async function activate(context) {
  const runCmd = vscode.commands.registerCommand(
    'extension.runPythonFunction',
    () => runPythonCommand('run_func')
  );

  const spinCmd = vscode.commands.registerCommand(
    'extension.spinPythonFunction',
    () => runPythonCommand('spin_func')
  );

  context.subscriptions.push(runCmd, spinCmd);

  // --- Diagnostic infrastructure ---
  const diagnosticCollection = vscode.languages.createDiagnosticCollection('metaflow');
  context.subscriptions.push(diagnosticCollection);

  let debounceTimer = null;
  function scheduleAnalysis(document) {
    if (document.languageId !== 'python') return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      try {
        const results = await analyzeDocument(document);
        const diags = results.map(d => {
          const range = new vscode.Range(d.line, d.col_start, d.line, d.col_end);
          const diag = new vscode.Diagnostic(range, d.message,
            d.severity === 'warning'
              ? vscode.DiagnosticSeverity.Warning
              : vscode.DiagnosticSeverity.Error);
          diag.source = 'metaflow';
          diag.code = d.rule;
          return diag;
        });
        diagnosticCollection.set(document.uri, diags);
      } catch (e) {
        // Server not ready or timeout — clear stale diagnostics
        diagnosticCollection.delete(document.uri);
      }
    }, 300);
  }

  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument(scheduleAnalysis),
    vscode.workspace.onDidChangeTextDocument(e => scheduleAnalysis(e.document)),
    vscode.workspace.onDidCloseTextDocument(doc => diagnosticCollection.delete(doc.uri))
  );

  // Resolve Python path and verify metaflow is available, then start server
  const pythonPath = await resolvePythonPathForServer();
  execFile(pythonPath, ['-c', 'import metaflow'], (err) => {
    if (err) {
      vscode.window.showErrorMessage(
        'metaflow-dev: Could not find a Python environment with Metaflow installed. ' +
        'Diagnostics are disabled. Set python.pythonPath in settings.'
      );
      return;
    }
    diagnosticsEnabled = true;
    startServer(pythonPath, context);
    vscode.workspace.textDocuments.forEach(scheduleAnalysis);
  });
}

function deactivate() {
  if (sharedTerminal) {
    sharedTerminal.dispose();
    sharedTerminal = null;
  }
  diagnosticsEnabled = false;
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
}

module.exports = { activate, deactivate };
