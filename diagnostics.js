const vscode = require('vscode');

function analyzeFlow(doc, collection) {
  if (doc.languageId !== 'python') {
    collection.delete(doc.uri);
    return;
  }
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