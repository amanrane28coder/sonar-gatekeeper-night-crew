import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createOmega, agent } from '@future-agi/omega-sdk';
import { createProviderFromModel } from '@future-agi/omega-core';
import { InMemoryMemoryStore } from '@future-agi/omega-memory';
import { checkReadme } from './checks.js';
import { fetchSonarSnapshot, filterSafeIssues } from './sonar.js';

const TRIAGE_INSTRUCTIONS = 'You may only rewrite supplied deterministic facts into concise triage wording. Never invent findings, rules, files, lines, tests, or gate results. Return a short plain-text summary only. No JSON, no tool calls, no handoffs, no agent names.';
const REPORT_INSTRUCTIONS = 'Draft brief report prose only from the supplied verified evidence. Do not infer or claim success without explicit test and Sonar evidence. Mention only fields present in the supplied JSON; never mention tests unless a test field is supplied. Reply with 2-3 plain sentences only. No JSON, no tool calls, no handoffs, no agent names.';

export function createWordingAgents(model = 'echo') {
  return createOmega({ ...(model.includes(':') ? { providers: [createProviderFromModel(model)] } : {}), agents: [
    agent({ id: 'scout', name: 'Scout', instructions: 'Collect evidence only through the deterministic SonarQube API client and README checks. Never infer findings.', model: 'echo', tools: [] }),
    agent({ id: 'fixer', name: 'Fixer', instructions: 'Delegate only bounded Sonar issue repairs to the Tirion CLI worker; never merge.', model: 'echo', tools: [] }),
    agent({ id: 'verifier-reporter', name: 'Verifier/Reporter', instructions: 'Accept only deterministic test and Sonar API evidence; write honest reports.', model: 'echo', tools: [] }),
    agent({ id: 'triage-wording', name: 'Triage wording', instructions: TRIAGE_INSTRUCTIONS, model, tools: [] }),
    agent({ id: 'report-drafting', name: 'Report drafting', instructions: REPORT_INSTRUCTIONS, model, tools: [] })
  ], memory: new InMemoryMemoryStore({ lexical: true }), defaultAgent: 'triage-wording' });
}

function targetHasTests(root) {
  const pending = [root];
  while (pending.length) {
    const directory = pending.pop();
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (['test', 'tests', '__tests__'].includes(entry.name)) return true;
        if (!['.git', 'node_modules', 'dist', 'coverage'].includes(entry.name)) pending.push(join(directory, entry.name));
      } else if (/((?:^|[./_-])test(?:[./_-]|$))|(\.(?:test|spec)\.[cm]?[jt]sx?$)/.test(entry.name)) return true;
    }
  }
  return false;
}

export async function scout(config) {
  const [sonar, deterministic] = await Promise.all([
    fetchSonarSnapshot(config), Promise.resolve(checkReadme(config.targetRepo))
  ]);
  const { queue, skipped } = filterSafeIssues(sonar.issues, sonar.gate, { hasTests: targetHasTests(config.targetRepo) });
  return { issues: queue, skipped, gate: sonar.gate, deterministic };
}

export function issueBranch(issue) {
  const safe = issue.key.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
  return `night-shift/${safe}`;
}

export function parseTirionResult(stdout) {
  try {
    const result = JSON.parse(stdout);
    const outcome = result.outcome ?? {};
    return {
      outcomeStatus: outcome.status ?? 'invalid-result-json',
      finalText: result.final_text ?? outcome.final_text ?? null,
      stopReason: result.stop_reason ?? outcome.stop_reason ?? null
    };
  } catch {
    return { outcomeStatus: 'invalid-result-json', finalText: null, stopReason: null };
  }
}

export function runTirion(config, issue, branch) {
  if (!issue.file || !issue.line) throw new Error(`Issue ${issue.key} has no exact file:line; refusing an unbounded Tirion task`);
  const prompt = [
    `Fix exactly SonarQube issue ${issue.key}.`, `Rule: ${issue.rule}.`, `Location: ${issue.file}:${issue.line}.`,
    `Observed message: ${issue.message || '(no message supplied by Sonar)'}.`,
    `Work only on branch ${branch}. Keep the change limited to this issue and the smallest necessary tests.`,
    `Do not merge, change branches other than ${branch}, or edit unrelated files.`,
    'Run no claims; the independent verifier will run tests and query SonarQube.'
  ].join('\n');
  return new Promise((resolve, reject) => {
    const sessionId = `night-shift-${issue.key.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}-${Date.now()}`;
    const child = spawn(config.tirionBin, ['--mode', 'build', '--access', 'workspace', '--allow-network=github.com,api.github.com,sonarcloud.io', '--timeout', '1800', '--format', 'result-json', '--session-id', sessionId, '--prompt', prompt], {
      cwd: config.targetRepo, shell: false, stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', TERM: process.env.TERM ?? '' }
    });
    let stdout = ''; let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => {
      resolve({ code, stdout, stderr, ...parseTirionResult(stdout) });
    });
  });
}

export const verifier = (config, branch) => fetchSonarSnapshot(config, branch);
