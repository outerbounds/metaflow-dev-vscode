const vscode = require('vscode');

// handles class X(FlowSpec), class X(Base, FlowSpec), class X(metaflow.FlowSpec)
function findFlowClasses(lines) {
  const flows = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^class\s+(\w+)\s*\(([^)]+)\)/);
    if (!m) continue;
    const bases = m[2].split(',').map(b => b.trim());
    const isFlow = bases.some(b => b === 'FlowSpec' || b.endsWith('.FlowSpec'));
    if (isFlow) flows.push({ name: m[1], classLine: i, steps: {} });
  }
  return flows;
}

// assigns each @step to the nearest FlowSpec class above it,
// bounded by class body so steps in non-flow classes dont bleed in
function collectSteps(lines, flows) {
  const classLines = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].match(/^class\s+\w+/)) classLines.push(i);
  }

  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i].trim() !== '@step') continue;
    let j = i + 1;
    while (j < lines.length && lines[j].trim() === '') j++;
    const defMatch = lines[j].trim().match(/^(?:async\s+)?def\s+(\w+)\s*\(self/);
    if (!defMatch) continue;

    let owner = null;
    for (const flow of flows) {
      if (flow.classLine < j && (!owner || flow.classLine > owner.classLine)) {
        owner = flow;
      }
    }
    if (!owner) continue;

    // no other class definition sits between owner and this step
    const interloper = classLines.find(cl => cl > owner.classLine && cl < j);
    if (interloper) continue;

    owner.steps[defMatch[1]] = { line: j, nextCalls: [], hasNext: false };
  }
}

function analyzeFlow(doc, collection) {
  if (doc.languageId !== 'python') {
    collection.delete(doc.uri);
    return;
  }

  const lines = doc.getText().split('\n');

  const flows = findFlowClasses(lines);
  if (flows.length === 0) { collection.set(doc.uri, []); return; }

  collectSteps(lines, flows);

  collection.set(doc.uri, []);
}

function registerDiagnostics(context) {
  const diagnosticCollection = vscode.languages.createDiagnosticCollection('metaflow');
  context.subscriptions.push(diagnosticCollection);

  let debounceTimer = null;

  // fire on file open
  vscode.workspace.onDidOpenTextDocument(doc => analyzeFlow(doc, diagnosticCollection), null, context.subscriptions);

  // fire on keystroke with debounce
  vscode.workspace.onDidChangeTextDocument(e => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => analyzeFlow(e.document, diagnosticCollection), 300);
  }, null, context.subscriptions);

  // fire on tab switch
  vscode.window.onDidChangeActiveTextEditor(editor => {
    if (editor) analyzeFlow(editor.document, diagnosticCollection);
  }, null, context.subscriptions);

  // fire on save
  vscode.workspace.onDidSaveTextDocument(doc => analyzeFlow(doc, diagnosticCollection), null, context.subscriptions);

  // clean up when file is closed
  vscode.workspace.onDidCloseTextDocument(doc => diagnosticCollection.delete(doc.uri), null, context.subscriptions);

  // analyze already-open editors at activation time
  vscode.window.visibleTextEditors.forEach(editor => analyzeFlow(editor.document, diagnosticCollection));
}

module.exports = { registerDiagnostics };