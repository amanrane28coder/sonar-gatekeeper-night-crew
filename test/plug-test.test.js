import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

test('demo plug-test kills real runCycle mid-Fixer and resumes without repeating work', () => {
  const result = spawnSync(process.execPath, ['scripts/demo-plug-test'], { encoding: 'utf8', timeout: 90000 });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /SIGKILLed mid-Fixer/);
  assert.match(result.stdout, /Tirion executions=1/);
  assert.match(result.stdout, /PRs in registry=1/);
  assert.match(result.stdout, /verdict=READY_TO_MERGE/);
});
