import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseTirionResult } from '../src/agents.js';
import { selectIssuesToFix } from '../src/crew.js';
import { checkoutBase, git } from '../src/git.js';

const gitSync = (cwd, ...args) => {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
};

test('selects up to two not-yet-completed issues after filtering completed queue entries', () => {
  const issues = ['DONE-1', 'DONE-2', 'SAFE-1', 'SAFE-2'].map((key) => ({ key }));
  const state = {
    'DONE-1': { verdict: 'READY_TO_MERGE' },
    'DONE-2': { verdict: 'READY_TO_MERGE' }
  };
  assert.deepEqual(selectIssuesToFix(issues, state).map(({ key }) => key), ['SAFE-1', 'SAFE-2']);
});

test('parses final_text and stop_reason from top-level result-json', () => {
  assert.deepEqual(parseTirionResult(JSON.stringify({ status: 'ok', final_text: 'done', stop_reason: 'completed', outcome: { status: 'success' } })), {
    outcomeStatus: 'success', finalText: 'done', stopReason: 'completed'
  });
});

test('checkoutBase returns a completed issue branch to base', async () => {
  const repo = mkdtempSync(join(tmpdir(), 'night-shift-checkout-'));
  try {
    gitSync(repo, 'init', '-b', 'main');
    gitSync(repo, 'config', 'user.email', 'test@example.com');
    gitSync(repo, 'config', 'user.name', 'Test');
    gitSync(repo, 'commit', '--allow-empty', '-m', 'base');
    gitSync(repo, 'switch', '-c', 'night-shift/issue');
    await checkoutBase(repo, 'main');
    assert.equal(await git(repo, ['branch', '--show-current']), 'main');
  } finally { rmSync(repo, { recursive: true, force: true }); }
});
