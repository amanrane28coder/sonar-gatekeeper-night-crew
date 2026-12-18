import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkReadme } from './checks.js';
import { scout, runTirion, issueBranch, verifier } from './agents.js';
import { ensureFixBranch, git, gh, runTests, runSetup, checkoutBase } from './git.js';
import { checkpoint, ensureCrewDirs, logStep, readState, stableId } from './state.js';
import { writeMorningReport } from './report.js';

export function loadConfig(env = process.env) {
  const number = Number(env.CYCLE_INTERVAL_MS ?? 1_800_000);
  if (!Number.isSafeInteger(number) || number < 60_000) throw new Error('CYCLE_INTERVAL_MS must be an integer >= 60000');
  const targetRepo = env.TARGET_REPO;
  const sonarToken = env.SONAR_TOKEN;
  const projectKey = env.SONAR_PROJECT_KEY;
  if (!targetRepo || !projectKey) throw new Error('Set TARGET_REPO and SONAR_PROJECT_KEY; SONAR_TOKEN is optional for public projects and required for private projects');
  return {
    targetRepo, sonarToken, projectKey,
    sonarUrl: (env.SONAR_HOST_URL ?? 'https://sonarcloud.io').replace(/\/$/, ''),
    baseBranch: env.TARGET_BASE_BRANCH ?? 'main', tirionBin: env.TIRION_BIN ?? 'tirion',
    model: 'echo', intervalMs: number, testCommand: env.TEST_COMMAND ?? 'npm test', setupCommand: env.SETUP_COMMAND ?? '',
    home: env.CREW_HOME ?? process.cwd()
  };
}

export function assessIncompleteFix({ changedFiles, diffBytes, targetFile }) {
  return changedFiles.length > 0 && changedFiles.length <= 3 && changedFiles.every((file) => file === targetFile || file.startsWith('test/')) && diffBytes <= 12000;
}

async function executeIssueWork(config, root, state, cycle, issue) {
  cycle.results ??= {};
  const branch = issueBranch(issue);
  const actionId = stableId(config.projectKey, issue.key, issue.rule, issue.file, issue.line);
  cycle.results[issue.key] = { actionId, branch, verdict: 'IN_PROGRESS' };
  checkpoint(root, state, cycle, `fixer:${issue.key}:prepared`, { currentIssue: issue.key });
  // Never carry work from a failed issue into the next branch.
  const currentBranch = await git(config.targetRepo, ['branch', '--show-current']);
  if (currentBranch !== branch && await git(config.targetRepo, ['status', '--porcelain'])) {
    await git(config.targetRepo, ['checkout', '--', '.']);
  }
  await ensureFixBranch(config.targetRepo, config.baseBranch, branch, actionId);
  const changes = await git(config.targetRepo, ['status', '--porcelain']);
  const committedWork = await git(config.targetRepo, ['diff', '--name-only', `${config.baseBranch}...HEAD`]);
  if (!changes && !committedWork) {
    logStep(root, cycle.id, `fixer:${issue.key}:started`, { actionId, branch });
    const result = await runTirion(config, issue, branch);
    logStep(root, cycle.id, `fixer:${issue.key}:finished`, { actionId, branch, outcomeStatus: result.outcomeStatus, exitCode: result.code, finalText: result.finalText, stopReason: result.stopReason, stdout: result.stdout.slice(-4000) });
    if (result.outcomeStatus !== 'success' || result.code !== 0) {
      const changedFiles = (await git(config.targetRepo, ['diff', '--name-only'])).split('\n').filter(Boolean);
      const diff = await git(config.targetRepo, ['diff', '--stat']);
      const diffBytes = (await git(config.targetRepo, ['diff', '--numstat'])).split('\n').reduce((sum, row) => sum + row.split('\t').slice(0, 2).reduce((n, value) => n + (Number(value) || 0), 0), 0);
      const bounded = assessIncompleteFix({ changedFiles, diffBytes, targetFile: issue.file });
      if (bounded) {
        const test = await runTests(config);
        if (test.passed) {
          cycle.results[issue.key] = { actionId, branch, tirionVerdict: 'tirion-incomplete-but-verified', tirionEvidence: { outcomeStatus: result.outcomeStatus, exitCode: result.code, finalText: result.finalText, stopReason: result.stopReason, test } };
          logStep(root, cycle.id, `fixer:${issue.key}:tirion-incomplete-but-verified`, cycle.results[issue.key].tirionEvidence);
        } else {
          await git(config.targetRepo, ['checkout', '--', '.']);
          logStep(root, cycle.id, `fixer:${issue.key}:failed`, { reason: 'incomplete Tirion and tests failed', test });
          throw new Error(`Tirion incomplete and tests failed for ${issue.key}`);
        }
      } else {
        await git(config.targetRepo, ['checkout', '--', '.']);
        logStep(root, cycle.id, `fixer:${issue.key}:failed`, { reason: 'incomplete Tirion with no bounded diff', changedFiles, diff });
        throw new Error(`Tirion incomplete with no bounded diff for ${issue.key}`);
      }
    }
  } else {
    logStep(root, cycle.id, `fixer:${issue.key}:resume-existing-work`, { actionId, branch });
  }
  const test = await runTests(config);
  checkpoint(root, state, cycle, `verifier:${issue.key}:tests`, { results: { ...cycle.results, [issue.key]: { actionId, branch, test } } });
  if (!test.passed) {
    const tails = test.evidence.map(({ command, stdout = '', stderr = '' }) => ({ command, stdout: stdout.slice(-4000), stderr: stderr.slice(-4000) }));
    logStep(root, cycle.id, `fixer:${issue.key}:test-failed`, { branch, tails });
    throw new Error(`Tests failed on ${branch}; see run log for command output`);
  }
  const changed = await git(config.targetRepo, ['status', '--porcelain']);
  if (changed) {
    await git(config.targetRepo, ['add', '-A']);
    await git(config.targetRepo, ['commit', '-m', `fix: resolve SonarQube ${issue.key}`, '--allow-empty']);
  }
  await git(config.targetRepo, ['push', '--set-upstream', 'origin', branch]);
  const existing = JSON.parse(await gh(config.targetRepo, ['pr', 'list', '--state', 'open', '--head', branch, '--base', config.baseBranch, '--json', 'number']));
  let prNumber;
  if (existing.length) prNumber = existing[0].number;
  else {
    await gh(config.targetRepo, ['pr', 'create', '--head', branch, '--base', config.baseBranch, '--title', `fix: resolve SonarQube ${issue.key}`, '--body', `Automated fix for SonarQube issue ${issue.key}. Merge remains a human decision.`]);
    const created = JSON.parse(await gh(config.targetRepo, ['pr', 'list', '--state', 'open', '--head', branch, '--base', config.baseBranch, '--json', 'number']));
    if (!created.length) throw new Error(`Could not find created PR for ${branch}`);
    prNumber = created[0].number;
  }
  let snapshot;
  for (let attempt = 0; attempt < 30; attempt++) {
    snapshot = await verifier(config, String(prNumber));
    if (snapshot.gate.status !== 'NONE') break;
    await new Promise((resolve) => setTimeout(resolve, 30_000));
  }
  const stillOpen = snapshot.issues.some((candidate) => candidate.key === issue.key);
  const verdict = snapshot.gate.status === 'OK' && !stillOpen ? 'READY_TO_MERGE' : 'REJECTED';
  cycle.results[issue.key] = { actionId, branch, pullRequest: prNumber, test, sonarGate: snapshot.gate.status, zeroNewIssues: !stillOpen, verdict, message: verdict === 'READY_TO_MERGE' ? 'Tests pass, PR gate OK, and zero new issues; ready for human merge. The target issue closes on merge.' : 'Not ready to merge.' };
  state.issues ??= {};
  if (verdict === 'READY_TO_MERGE') state.issues[issue.key] = { actionId, branch, pullRequest: prNumber, verdict, verifiedAt: new Date().toISOString() };
  checkpoint(root, state, cycle, `verifier:${issue.key}:${verdict.toLowerCase()}`, { results: cycle.results });
  if (verdict !== 'READY_TO_MERGE') throw new Error(`PR verification rejected ${issue.key}: gate=${snapshot.gate.status}, zeroNewIssues=${!stillOpen}`);
}

async function executeIssue(config, root, state, cycle, issue) {
  try {
    await executeIssueWork(config, root, state, cycle, issue);
  } finally {
    await checkoutBase(config.targetRepo, config.baseBranch);
  }
}

export async function runCycle(config, { root = config.home } = {}) {
  ensureCrewDirs(root);
  const state = readState(root);
  const cycleId = stableId('cycle', new Date().toISOString().slice(0, 16));
  const cycle = state.cycles[cycleId] ?? { id: cycleId, startedAt: new Date().toISOString(), baseBranch: config.baseBranch, failures: [], results: {} };
  state.cycles[cycleId] = cycle;
  if (cycle.phase === 'complete') return cycle;
  checkpoint(root, state, cycle, 'scout:started');
  try {
    const snapshot = await scout(config);
    cycle.snapshot = snapshot;
    state.issues ??= {};
    checkpoint(root, state, cycle, 'scout:complete', { issueCount: snapshot.issues.length, gate: snapshot.gate.status });
    for (const skipped of snapshot.skipped ?? []) logStep(root, cycle.id, `scout:skipped:${skipped.issue.key}`, { issue: skipped.issue.key, reason: skipped.reason });
    let setupDone = false;
    const setupDependencies = async () => {
      if (setupDone || cycle.setupDeps) return cycle.setupDeps;
      setupDone = true;
      const result = await runSetup(config);
      cycle.setupDeps = result;
      logStep(root, cycle.id, 'setup:deps', result);
      if (!result.skipped && !result.passed) throw new Error('Target dependency setup failed; see setup:deps log');
      return result;
    };
    for (const issue of snapshot.issues.slice(0, 2)) {
      if (state.issues[issue.key]?.verdict === 'READY_TO_MERGE') {
        try {
          const pr = JSON.parse(await gh(config.targetRepo, ['pr', 'view', String(state.issues[issue.key].pullRequest), '--json', 'state,mergedAt']));
          if (pr.state === 'MERGED') {
            const mainSnapshot = await verifier(config, '');
            const closed = !mainSnapshot.issues.some((candidate) => candidate.key === issue.key);
            cycle.results[issue.key] = { ...state.issues[issue.key], postMerge: closed ? 'CLOSED_ON_MAIN' : 'NOT_YET_CLOSED_ON_MAIN', message: closed ? 'Confirmed closed on main after merge.' : 'Merged, but issue is not yet confirmed closed on main.' };
            checkpoint(root, state, cycle, `post-merge:${issue.key}`, { results: cycle.results });
            if (!closed) continue;
            state.issues[issue.key].postMerge = 'CLOSED_ON_MAIN';
          }
        } catch (error) { logStep(root, cycle.id, `post-merge:${issue.key}:check-failed`, { error: error.message }); }
        if (cycle.results[issue.key]?.verdict === 'READY_TO_MERGE' || state.issues[issue.key]?.verdict === 'READY_TO_MERGE') continue;
      }
      if (cycle.results[issue.key]?.verdict === 'READY_TO_MERGE') continue;
      try { await setupDependencies(); await executeIssue(config, root, state, cycle, issue); }
      catch (error) {
        cycle.failures.push({ issue: issue.key, error: error.message });
        checkpoint(root, state, cycle, `fixer:${issue.key}:failed`, { failures: cycle.failures });
      }
    }
    const reportPath = writeMorningReport(root, cycle);
    checkpoint(root, state, cycle, 'complete', { reportPath });
    return cycle;
  } catch (error) {
    cycle.failures.push({ step: cycle.phase, error: error.message });
    checkpoint(root, state, cycle, 'failed', { failures: cycle.failures });
    throw error;
  }
}

export async function watch(config) {
  mkdirSync(config.home, { recursive: true });
  while (!config.stopSignal?.aborted) {
    try { await runCycle(config); }
    catch (error) { logStep(config.home, stableId('watch', Date.now()), 'cycle-failure', { error: error.message }); }
    if (config.stopSignal?.aborted) break;
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, config.intervalMs);
      config.stopSignal?.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
    });
  }
}

export function localChecks(config) { return checkReadme(config.targetRepo); }
