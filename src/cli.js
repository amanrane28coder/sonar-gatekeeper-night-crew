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
    const snapshot = await scout(config);
    console.log(JSON.stringify({ queue: snapshot.issues.map((issue) => ({ key: issue.key, effortMinutes: issue.effortMinutes, gateBlocking: issue.gateBlocking })), skipped: snapshot.skipped.map(({ issue, reason }) => ({ key: issue.key, reason })) }, null, 2));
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
