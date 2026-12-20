import { readFileSync } from 'node:fs';
import { runCycle, watch, loadConfig } from './crew.js';
import { createWordingAgents } from './agents.js';

function loadEnvFile() {
  try {
    for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
      const separator = line.indexOf('=');
      if (separator < 0) continue;
      const key = line.slice(0, separator).trim();
      if (!/^[A-Za-z_]\w*$/.test(key) || process.env[key] !== undefined) continue;
      const value = line.slice(separator + 1).trim();
      process.env[key] = value.replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

loadEnvFile();
const config = loadConfig();
if (process.argv[2] === 'watch') {
  await watch(config);
} else if (process.argv[2] === 'run-once' || process.argv[2] === 'dry-run') {
  const app = createWordingAgents(config.model);
  if (process.argv[2] === 'dry-run') {
    const { scout } = await import('./agents.js');
    const targets = config.targets?.length ? config.targets : [{ targetRepo: config.targetRepo, projectKey: config.projectKey }];
    const results = [];
    for (const target of targets) {
      const snapshot = await scout({ ...config, ...target });
      results.push({ projectKey: target.projectKey, gate: snapshot.gate.status, queue: snapshot.issues.map((issue) => ({ key: issue.key, rule: issue.rule, file: issue.file, line: issue.line, effortMinutes: issue.effortMinutes, gateBlocking: issue.gateBlocking })), skipped: snapshot.skipped.map(({ issue, reason }) => ({ key: issue.key, rule: issue.rule, reason })) });
    }
    console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, 2));
    process.exitCode = 0;
  } else {
  const cycle = await runCycle(config);
  const draft = await app.run('triage-wording', JSON.stringify({ gate: cycle.snapshot?.gate, issues: cycle.snapshot?.issues?.length ?? 0, failures: cycle.failures.length }));
  console.log(JSON.stringify({ cycleId: cycle.id, gate: cycle.snapshot?.gate?.status, report: cycle.reportPath, wording: draft.content }));
  }
} else {
  console.error('Usage: node src/cli.js [run-once|watch]');
  process.exitCode = 2;
}
