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

// replace comment text with spaces to preserve character offsets
function stripPythonCommentPreserveLength(line) {
  let inSingle = false;
  let inDouble = false;
  let escaped = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (escaped) { escaped = false; continue; }
    if ((inSingle || inDouble) && ch === '\\') { escaped = true; continue; }
    if (!inDouble && ch === "'") { inSingle = !inSingle; continue; }
    if (!inSingle && ch === '"') { inDouble = !inDouble; continue; }

    if (!inSingle && !inDouble && ch === '#') {
      return line.slice(0, i) + ' '.repeat(line.length - i);
    }
  }
  return line;
}

// map a character offset in joined bodyText back to original line + col
function resolveRefPosition(lines, defLine, bodyText, searchHint, refName) {
  const pattern = new RegExp(`self\\.${refName}\\b`);
  const slice = bodyText.slice(searchHint);
  const idx = slice.search(pattern);
  if (idx === -1) return null;
  const absIdx = searchHint + idx;
  const before = bodyText.slice(0, absIdx);
  const lineOffset = before.split('\n').length - 1;
  const actualLine = defLine + lineOffset;
  const lastNewline = before.lastIndexOf('\n');
  const col = absIdx - lastNewline - 1 + 'self.'.length;
  return { line: actualLine, col };
}

// find all self.next() calls in each step body, including multiple calls in if/else branches
function scanNextCalls(lines, steps) {
  for (const stepName of Object.keys(steps)) {
    const defLine = steps[stepName].line;
    const defIndent = lines[defLine].match(/^(\s*)/)[1].length;

    let endLine = lines.length;
    for (let l = defLine + 1; l < lines.length; l++) {
      const trimmed = lines[l].trim();
      if (trimmed === '') continue;
      if (lines[l].match(/^(\s*)/)[1].length <= defIndent) { endLine = l; break; }
    }

    const bodyText = lines
      .slice(defLine, endLine)
      .map(stripPythonCommentPreserveLength)
      .join('\n');

    const nextRe = /self\.next\s*\(([^)]+)\)/g;
    let match;
    while ((match = nextRe.exec(bodyText)) !== null) {
      steps[stepName].hasNext = true;
      const args = match[1].split(',').map(a => a.trim());
      for (const arg of args) {
        if (arg.includes('=')) continue; // skip foreach=, condition= etc
        const methodRef = arg.match(/^self\.(\w+)$/);
        if (!methodRef) continue;
        const refName = methodRef[1];
        const pos = resolveRefPosition(lines, defLine, bodyText, match.index, refName);
        if (pos) steps[stepName].nextCalls.push({ name: refName, line: pos.line, col: pos.col });
      }
    }
  }
}

// create a diagnostic with metaflow as source for Problems panel
function makeDiag(line, startChar, endChar, message, severity) {
  const range = new vscode.Range(line, startChar, line, endChar);
  const diag = new vscode.Diagnostic(range, message, severity);
  diag.source = 'metaflow';
  return diag;
}

function analyzeFlow(doc, collection) {
  if (doc.languageId !== 'python') {
    collection.delete(doc.uri);
    return;
  }

  const lines = doc.getText().split('\n');
  const diagnostics = [];

  const flows = findFlowClasses(lines);
  if (flows.length === 0) { collection.set(doc.uri, []); return; }

  collectSteps(lines, flows);
  for (const flow of flows) {
    const steps = flow.steps;
    const stepNames = Object.keys(steps);

    scanNextCalls(lines, steps);

    // missing start or end: will crash at runtime
    for (const required of ['start', 'end']) {
      if (!steps[required]) {
        const len = lines[flow.classLine].length;
        diagnostics.push(makeDiag(flow.classLine, 0, len,
          `Flow '${flow.name}' is missing a '${required}' step.`,
          vscode.DiagnosticSeverity.Error));
      }
    }

    // self.next() pointing at a method that isn't a @step
    for (const stepName of stepNames) {
      for (const nc of steps[stepName].nextCalls) {
        if (!steps[nc.name]) {
          diagnostics.push(makeDiag(nc.line, nc.col, nc.col + nc.name.length,
            `self.next() references '${nc.name}', which is not a @step method.`,
            vscode.DiagnosticSeverity.Error));
        }
      }
    }

    // step has no self.next() at all
    for (const stepName of stepNames) {
      if (stepName === 'end') continue;
      if (!steps[stepName].hasNext) {
        const l = steps[stepName].line;
        const col = lines[l].indexOf(stepName);
        diagnostics.push(makeDiag(l, col, col + stepName.length,
          `Step '${stepName}' is missing a self.next() call.`,
          vscode.DiagnosticSeverity.Warning));
      }
    }

    // unreachable steps via BFS from start
    if (steps['start']) {
      const reachable = new Set();
      const queue = ['start'];
      while (queue.length) {
        const cur = queue.shift();
        if (reachable.has(cur)) continue;
        reachable.add(cur);
        for (const nc of (steps[cur]?.nextCalls || [])) {
          if (steps[nc.name] && !reachable.has(nc.name)) queue.push(nc.name);
        }
      }
      for (const stepName of stepNames) {
        if (!reachable.has(stepName)) {
          const l = steps[stepName].line;
          const col = lines[l].indexOf(stepName);
          diagnostics.push(makeDiag(l, col, col + stepName.length,
            `Step '${stepName}' is not reachable from 'start'.`,
            vscode.DiagnosticSeverity.Warning));
        }
      }
    }
  }

  collection.set(doc.uri, diagnostics);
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