const assert = require('assert');
const { DECORATOR_INFO } = require('../src/decorators');

// ---------------------------------------------------------------------------
// Lightweight mocks for the vscode module so we can require hoverProvider.js
// outside of a real VS Code host.
// ---------------------------------------------------------------------------
const vscodeStub = {
  MarkdownString: class MarkdownString {
    constructor(value = '', supportThemeIcons = false) {
      this._value = value;
      this.isTrusted = false;
      this.supportHtml = false;
    }
    appendMarkdown(md) { this._value += md; return this; }
    get value() { return this._value; }
  },
  Range: class Range {
    constructor(startLine, startChar, endLine, endChar) {
      this.start = { line: startLine, character: startChar };
      this.end   = { line: endLine,   character: endChar   };
    }
  },
  Hover: class Hover {
    constructor(contents, range) {
      this.contents = contents;
      this.range = range;
    }
  }
};

// Patch require so that `require('vscode')` returns our stub.
const Module = require('module');
const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request === 'vscode') return request;
  return originalResolveFilename.call(this, request, parent, isMain, options);
};
const originalLoad = Module._cache;
require.cache['vscode'] = { id: 'vscode', filename: 'vscode', loaded: true, exports: vscodeStub };

// Now we can safely require the hover provider:
const { createDecoratorHoverProvider, buildHoverMarkdown } = require('../src/hoverProvider');

// ---------------------------------------------------------------------------
// Helper: build a fake document + position for the hover provider
// ---------------------------------------------------------------------------
function makeFakeDoc(lines) {
  return {
    lineAt(lineNum) {
      return { text: lines[lineNum] || '' };
    }
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('buildHoverMarkdown', () => {

  it('should produce markdown containing the decorator name', () => {
    const md = buildHoverMarkdown('retry', DECORATOR_INFO.retry);
    assert.ok(md.value.includes('@retry'));
  });

  it('should include "Step Decorator" for step-level decorators', () => {
    const md = buildHoverMarkdown('retry', DECORATOR_INFO.retry);
    assert.ok(md.value.includes('Step Decorator'));
  });

  it('should include "Flow Decorator" for flow-level decorators', () => {
    const md = buildHoverMarkdown('schedule', DECORATOR_INFO.schedule);
    assert.ok(md.value.includes('Flow Decorator'));
  });

  it('should include the description text', () => {
    const md = buildHoverMarkdown('timeout', DECORATOR_INFO.timeout);
    assert.ok(md.value.includes(DECORATOR_INFO.timeout.description));
  });

  it('should render a parameter table with all params', () => {
    const md = buildHoverMarkdown('kubernetes', DECORATOR_INFO.kubernetes);
    for (const p of DECORATOR_INFO.kubernetes.params) {
      assert.ok(md.value.includes(p.name),
        `Parameter "${p.name}" should appear in the tooltip`);
    }
  });

  it('should contain a link to the documentation', () => {
    const md = buildHoverMarkdown('batch', DECORATOR_INFO.batch);
    assert.ok(md.value.includes(DECORATOR_INFO.batch.docUrl));
    assert.ok(md.value.includes('View full documentation'));
  });

  it('should handle decorators with no params (e.g. @parallel)', () => {
    const md = buildHoverMarkdown('parallel', DECORATOR_INFO.parallel);
    assert.ok(md.value.includes('@parallel'));
    // Should NOT contain a table header when there are zero params
    assert.ok(!md.value.includes('| Parameter |'),
      '@parallel has no params so there should be no parameter table');
  });
});

describe('createDecoratorHoverProvider – provideHover', () => {

  const provider = createDecoratorHoverProvider();

  it('should return a Hover for a known decorator', () => {
    const doc = makeFakeDoc(['    @retry(times=5)']);
    const pos = { line: 0, character: 5 }; // on "retry"
    const hover = provider.provideHover(doc, pos, null);
    assert.ok(hover, 'Expected a Hover object');
    assert.ok(hover.contents.value.includes('@retry'));
  });

  it('should return null for an unknown decorator', () => {
    const doc = makeFakeDoc(['    @unknown_decorator']);
    const pos = { line: 0, character: 5 };
    const hover = provider.provideHover(doc, pos, null);
    assert.strictEqual(hover, null);
  });

  it('should return null when cursor is not on a decorator', () => {
    const doc = makeFakeDoc(['def start(self):']);
    const pos = { line: 0, character: 4 };
    const hover = provider.provideHover(doc, pos, null);
    assert.strictEqual(hover, null);
  });

  it('should return a Hover when cursor is exactly on the @ symbol', () => {
    const doc = makeFakeDoc(['@retry']);
    const pos = { line: 0, character: 0 }; // on '@'
    const hover = provider.provideHover(doc, pos, null);
    assert.ok(hover, 'Hovering on @ should still show the decorator tooltip');
  });

  it('should return a Hover when cursor is on the last character of the name', () => {
    const doc = makeFakeDoc(['@retry']);
    const pos = { line: 0, character: 5 }; // on 'y'
    const hover = provider.provideHover(doc, pos, null);
    assert.ok(hover);
  });

  it('should return null when cursor is past the decorator name', () => {
    const doc = makeFakeDoc(['@retry(times=5)']);
    const pos = { line: 0, character: 7 }; // on '(' — past the name
    const hover = provider.provideHover(doc, pos, null);
    assert.strictEqual(hover, null);
  });

  it('should handle indented decorators', () => {
    const doc = makeFakeDoc(['        @kubernetes(cpu=2)']);
    const pos = { line: 0, character: 10 }; // on 'k'
    const hover = provider.provideHover(doc, pos, null);
    assert.ok(hover);
    assert.ok(hover.contents.value.includes('@kubernetes'));
  });

  it('should handle @conda_base (underscore in name)', () => {
    const doc = makeFakeDoc(['@conda_base(python="3.9")']);
    const pos = { line: 0, character: 5 }; // on 'a' in conda_base
    const hover = provider.provideHover(doc, pos, null);
    assert.ok(hover);
    assert.ok(hover.contents.value.includes('@conda_base'));
    assert.ok(hover.contents.value.includes('Flow Decorator'));
  });

  it('should handle @trigger_on_finish', () => {
    const doc = makeFakeDoc(["@trigger_on_finish(flow='UpstreamFlow')"]);
    const pos = { line: 0, character: 5 };
    const hover = provider.provideHover(doc, pos, null);
    assert.ok(hover);
    assert.ok(hover.contents.value.includes('@trigger_on_finish'));
  });

  it('should handle @parallel (no-param decorator)', () => {
    const doc = makeFakeDoc(['@parallel']);
    const pos = { line: 0, character: 3 };
    const hover = provider.provideHover(doc, pos, null);
    assert.ok(hover);
    assert.ok(hover.contents.value.includes('@parallel'));
  });

  it('should handle @pytorch_parallel', () => {
    const doc = makeFakeDoc(['@pytorch_parallel']);
    const pos = { line: 0, character: 5 };
    const hover = provider.provideHover(doc, pos, null);
    assert.ok(hover);
    assert.ok(hover.contents.value.includes('@pytorch_parallel'));
  });

  it('should provide correct range covering only the decorator token', () => {
    const doc = makeFakeDoc(['    @resources(cpu=4, memory=8192)']);
    const pos = { line: 0, character: 8 };
    const hover = provider.provideHover(doc, pos, null);
    assert.ok(hover);
    // '@resources' starts at col 4, ends at col 14
    assert.strictEqual(hover.range.start.character, 4);
    assert.strictEqual(hover.range.end.character, 14);
  });

  it('should work for every decorator in DECORATOR_INFO', () => {
    for (const name of Object.keys(DECORATOR_INFO)) {
      const line = `@${name}`;
      const doc = makeFakeDoc([line]);
      const pos = { line: 0, character: 1 }; // on first char of name
      const hover = provider.provideHover(doc, pos, null);
      assert.ok(hover, `Hovering on @${name} should return a Hover`);
      assert.ok(hover.contents.value.includes(`@${name}`),
        `Tooltip for @${name} should contain the name`);
    }
  });
});
