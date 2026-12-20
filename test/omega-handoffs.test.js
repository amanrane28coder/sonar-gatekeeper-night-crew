import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureCrewDirs } from '../src/state.js';
import { recordOmegaHandoff, readOmegaHandoffs, CREW_WORKFLOW } from '../src/omega-handoffs.js';

test('Omega durable handoffs persist across store instances and resume reads them', async () => {
  const root = mkdtempSync(join(tmpdir(), 'omega-handoff-'));
  try {
    ensureCrewDirs(root);
    const cycle = { id: 'cycle-test', startedAt: new Date().toISOString() };
    await recordOmegaHandoff(root, cycle, 'scout', 'fixer', { queuedIssues: 2, gate: 'ERROR' });
    await recordOmegaHandoff(root, cycle, 'fixer', 'verifier', { issue: 'K1', verdict: 'READY_TO_MERGE', pullRequest: 3 });
    await recordOmegaHandoff(root, cycle, 'verifier', 'reporter', { failures: 0 });
    await recordOmegaHandoff(root, cycle, 'reporter', 'complete', { failures: 0 });
    assert.ok(existsSync(join(root, 'state', 'omega-workflow-runs.json')));
    const { record, handoffs, completedNodeIds } = await readOmegaHandoffs(root, 'cycle-test');
    assert.equal(record.workflowId, CREW_WORKFLOW.id);
    assert.equal(record.status, 'succeeded');
    assert.deepEqual(handoffs.map((h) => `${h.from}->${h.to}`), ['scout->fixer', 'fixer->verifier', 'verifier->reporter', 'reporter->complete']);
    assert.deepEqual(completedNodeIds, ['scout', 'fixer', 'verifier', 'reporter']);
    assert.equal(record.run.checkpoints.length, 4);
    const log = readFileSync(join(root, 'runs', 'cycle-test.jsonl'), 'utf8');
    assert.match(log, /omega:handoff:scout->fixer/);
    assert.match(log, /omega:handoff:reporter->complete/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
