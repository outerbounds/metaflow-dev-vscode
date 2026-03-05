const assert = require('assert');
const { DECORATOR_INFO } = require('../src/decorators');

describe('DECORATOR_INFO', () => {

  const expectedStepDecorators = [
    'step', 'retry', 'catch', 'timeout', 'resources',
    'environment', 'card', 'secrets', 'kubernetes', 'batch',
    'conda', 'pypi', 'parallel', 'pytorch_parallel'
  ];

  const expectedFlowDecorators = [
    'conda_base', 'pypi_base', 'project', 'schedule',
    'trigger', 'trigger_on_finish'
  ];

  it('should export a non-empty object', () => {
    assert.ok(DECORATOR_INFO);
    assert.ok(typeof DECORATOR_INFO === 'object');
    assert.ok(Object.keys(DECORATOR_INFO).length > 0);
  });

  it('should contain all expected step-level decorators', () => {
    for (const name of expectedStepDecorators) {
      assert.ok(DECORATOR_INFO[name], `Missing step decorator: ${name}`);
      assert.strictEqual(DECORATOR_INFO[name].level, 'step', `${name} should be level "step"`);
    }
  });

  it('should contain all expected flow-level decorators', () => {
    for (const name of expectedFlowDecorators) {
      assert.ok(DECORATOR_INFO[name], `Missing flow decorator: ${name}`);
      assert.strictEqual(DECORATOR_INFO[name].level, 'flow', `${name} should be level "flow"`);
    }
  });

  it('every decorator should have description, params, docUrl, and level', () => {
    for (const [name, info] of Object.entries(DECORATOR_INFO)) {
      assert.ok(typeof info.description === 'string' && info.description.length > 0,
        `${name}: description must be a non-empty string`);
      assert.ok(Array.isArray(info.params),
        `${name}: params must be an array`);
      assert.ok(typeof info.docUrl === 'string' && info.docUrl.startsWith('https://'),
        `${name}: docUrl must be a valid https URL`);
      assert.ok(info.level === 'step' || info.level === 'flow',
        `${name}: level must be "step" or "flow"`);
    }
  });

  it('every param should have name, type, default, and description', () => {
    for (const [decName, info] of Object.entries(DECORATOR_INFO)) {
      for (const param of info.params) {
        assert.ok(typeof param.name === 'string' && param.name.length > 0,
          `${decName}: param name must be a non-empty string`);
        assert.ok(typeof param.type === 'string' && param.type.length > 0,
          `${decName}.${param.name}: type must be a non-empty string`);
        assert.ok(typeof param.default === 'string',
          `${decName}.${param.name}: default must be a string`);
        assert.ok(typeof param.description === 'string' && param.description.length > 0,
          `${decName}.${param.name}: description must be a non-empty string`);
      }
    }
  });

  it('@retry should have times and minutes_between_retries params', () => {
    const retry = DECORATOR_INFO.retry;
    const paramNames = retry.params.map(p => p.name);
    assert.ok(paramNames.includes('times'));
    assert.ok(paramNames.includes('minutes_between_retries'));
    assert.strictEqual(retry.params.find(p => p.name === 'times').default, '3');
    assert.strictEqual(retry.params.find(p => p.name === 'minutes_between_retries').default, '2');
  });

  it('@kubernetes should have cpu, memory, disk, image params', () => {
    const k8s = DECORATOR_INFO.kubernetes;
    const paramNames = k8s.params.map(p => p.name);
    assert.ok(paramNames.includes('cpu'));
    assert.ok(paramNames.includes('memory'));
    assert.ok(paramNames.includes('disk'));
    assert.ok(paramNames.includes('image'));
  });

  it('@batch should have cpu, gpu, memory, image, queue params', () => {
    const b = DECORATOR_INFO.batch;
    const paramNames = b.params.map(p => p.name);
    assert.ok(paramNames.includes('cpu'));
    assert.ok(paramNames.includes('gpu'));
    assert.ok(paramNames.includes('memory'));
    assert.ok(paramNames.includes('image'));
    assert.ok(paramNames.includes('queue'));
  });

  it('docUrl should point to the correct Metaflow docs page', () => {
    assert.ok(DECORATOR_INFO.retry.docUrl.includes('/step-decorators/retry'));
    assert.ok(DECORATOR_INFO.schedule.docUrl.includes('/flow-decorators/schedule'));
    assert.ok(DECORATOR_INFO.kubernetes.docUrl.includes('/step-decorators/kubernetes'));
    assert.ok(DECORATOR_INFO.project.docUrl.includes('/flow-decorators/project'));
  });
});
