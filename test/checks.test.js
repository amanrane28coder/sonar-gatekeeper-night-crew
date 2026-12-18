import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runSetup } from '../src/git.js';
import { checkReadme } from '../src/checks.js';
import { watch, assessIncompleteFix, pollVerifier } from '../src/crew.js';
import fixerFixtures from './fixtures/fixer-outcomes.json' with { type: 'json' };

const fixtureRepo = (readme) => {
  const root = mkdtempSync(join(tmpdir(), 'omega-night-crew-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  writeFileSync(join(root, 'README.md'), readme);
  writeFileSync(join(root, 'src', 'index.js'), '');
  return root;
};

test('sets up locked target dependencies once through npm ci without scripts', async () => {
  const root = mkdtempSync(join(tmpdir(), 'omega-setup-'));
  const bin = join(root, 'bin');
  const target = join(root, 'target');
  mkdirSync(bin); mkdirSync(target);
  writeFileSync(join(target, 'package.json'), '{}');
  writeFileSync(join(target, 'package-lock.json'), '{}');
  const record = join(root, 'args');
  const npm = join(bin, 'npm');
  writeFileSync(npm, `#!/bin/sh\nprintf '%s\\n' "$*" > '${record}'\nmkdir -p node_modules\n`);
  chmodSync(npm, 0o755);
  const previousPath = process.env.PATH;
  process.env.PATH = `${bin}:${previousPath ?? ''}`;
  try {
    const result = await runSetup({ targetRepo: target });
    assert.equal(result.passed, true);
    assert.equal((await import('node:fs')).readFileSync(record, 'utf8').trim(), 'ci --ignore-scripts');
    assert.deepEqual(await runSetup({ targetRepo: target }), { skipped: true, reason: 'dependencies already installed or no npm manifest' });
  } finally { process.env.PATH = previousPath; rmSync(root, { recursive: true, force: true }); }
});

test('classifies incomplete Tirion fixtures by bounded diff presence', () => {
  for (const fixture of fixerFixtures) {
    assert.equal(assessIncompleteFix({ ...fixture, targetFile: 'src/checks.js' }), fixture.expectedBounded, fixture.name);
  }
});

test('checks README npm scripts and documented file paths against disk', () => {
  const root = fixtureRepo('# Demo\nRun `npm run test`. See `src/index.js` and `src/missing.js`.\n');
  try {
    const { findings } = checkReadme(root);
    assert.deepEqual(findings.map((finding) => [finding.kind, finding.ok]), [['command', true], ['file', true], ['file', false]]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Verifier retries HTTP 404 and NONE then returns the available OK gate', async () => {
  const seen = [];
  const statuses = [new Error('SonarQube API /api/qualitygates/project_status returned HTTP 404'), { gate: { status: 'NONE' } }, { gate: { status: 'OK' }, issues: [] }];
  const result = await pollVerifier(async () => {
    const next = statuses.shift();
    if (next instanceof Error) throw next;
    return next;
  }, {}, 42, { onAttempt: (attempt) => seen.push(attempt), sleep: async () => {}, timeoutMs: 1000 });
  assert.equal(result.gate.status, 'OK');
  assert.deepEqual(seen.map(({ status }) => status), ['HTTP 404', 'NONE', 'OK']);
});

test('watch exits immediately when its stop signal is already aborted', async () => {
  const home = mkdtempSync(join(tmpdir(), 'omega-watch-'));
  try {
    await assert.doesNotReject(watch({ home, intervalMs: 60_000, stopSignal: AbortSignal.abort() }));
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('reports undocumented npm scripts and paths that escape the repository', () => {
  const root = fixtureRepo('Run `npm run build`. See `../outside.js`.\n');
  try {
    const { findings } = checkReadme(root);
    const command = findings.find((finding) => finding.kind === 'command');
    const escapedPath = findings.find((finding) => finding.value === '../outside.js');
    assert.equal(command.ok, false);
    assert.match(command.evidence, /does not contain build/);
    assert.equal(escapedPath.ok, false);
    assert.match(escapedPath.evidence, /escapes/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
