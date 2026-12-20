import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCrewWorkflow } from '../src/omega-workflow.js';
import { loadConfig } from '../src/crew.js';

test('AgentWorkflowRunner drives Scout->Fixer->Verifier->Reporter with durable checkpoints', async () => {
  const root = mkdtempSync(join(tmpdir(), 'omega-wf-'));
  const summary = await runCrewWorkflow(root, { id: 'cycle-test', startedAt: new Date().toISOString() }, { gate: 'OK', queuedIssues: 2 });
  assert.equal(summary.status, 'succeeded');
  assert.deepEqual(summary.steps.map((s) => s.nodeId), ['scout', 'fixer', 'verifier', 'reporter']);
  assert.ok(summary.checkpoints >= 4);
  assert.ok(existsSync(join(root, 'state', 'omega-workflow-runs.json')));
  const log = readFileSync(join(root, 'runs', 'cycle-test.jsonl'), 'utf8');
  assert.match(log, /omega:workflow-runner/);
});

test('multi-target config parses second backlog', () => {
  const config = loadConfig({ TARGET_REPO: '/a', SONAR_PROJECT_KEY: 'org_a', TARGET_REPO_2: '/b', SONAR_PROJECT_KEY_2: 'org_b' });
  assert.equal(config.targets.length, 2);
  assert.equal(config.targets[1].projectKey, 'org_b');
});
