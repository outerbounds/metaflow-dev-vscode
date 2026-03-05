const vscode = require('vscode');
const { DECORATOR_INFO } = require('./decorators');

/**
 * Regex to match a Metaflow decorator on the current line.
 * Captures the decorator name (e.g. "retry", "conda_base", "trigger_on_finish").
 */
const DECORATOR_REGEX = /@([a-zA-Z_][a-zA-Z0-9_]*)/;

/**
 * Builds a Markdown tooltip for the given decorator info.
 */
function buildHoverMarkdown(name, info) {
  const md = new vscode.MarkdownString('', true);
  md.isTrusted = true;
  md.supportHtml = true;

  // Header
  md.appendMarkdown(`### \`@${name}\` — ${info.level === 'flow' ? 'Flow' : 'Step'} Decorator\n\n`);

  // Description
  md.appendMarkdown(`${info.description}\n\n`);

  // Parameter table
  if (info.params && info.params.length > 0) {
    md.appendMarkdown(`| Parameter | Type | Default | Description |\n`);
    md.appendMarkdown(`|:---|:---|:---|:---|\n`);
    for (const p of info.params) {
      // Escape pipes inside values
      const desc = p.description.replace(/\|/g, '\\|');
      const type = p.type.replace(/\|/g, '\\|');
      md.appendMarkdown(`| \`${p.name}\` | \`${type}\` | \`${p.default}\` | ${desc} |\n`);
    }
    md.appendMarkdown('\n');
  }

  // Link to docs
  md.appendMarkdown(`[📖 View full documentation](${info.docUrl})\n`);

  return md;
}

/**
 * Returns a HoverProvider for Metaflow decorators in Python files.
 */
function createDecoratorHoverProvider() {
  return {
    provideHover(document, position, _token) {
      const line = document.lineAt(position.line);
      const lineText = line.text;

      // Find all decorator matches on this line
      const globalRegex = /@([a-zA-Z_][a-zA-Z0-9_]*)/g;
      let match;
      while ((match = globalRegex.exec(lineText)) !== null) {
        const decoratorName = match[1];
        const startCol = match.index;           // position of '@'
        const endCol = match.index + match[0].length;

        // Check if cursor is on this decorator token
        if (position.character >= startCol && position.character <= endCol) {
          const info = DECORATOR_INFO[decoratorName];
          if (info) {
            const range = new vscode.Range(
              position.line, startCol,
              position.line, endCol
            );
            return new vscode.Hover(buildHoverMarkdown(decoratorName, info), range);
          }
        }
      }

      return null;
    }
  };
}

module.exports = { createDecoratorHoverProvider, buildHoverMarkdown };
