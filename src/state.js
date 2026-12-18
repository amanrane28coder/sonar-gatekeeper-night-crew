import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function ensureCrewDirs(root) {
  for (const name of ['state', 'runs', 'reports']) mkdirSync(join(root, name), { recursive: true });
}

export function readState(root) {
  try { return JSON.parse(readFileSync(join(root, 'state', 'crew.json'), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return { schema: 1, cycles: {}, issues: {} }; throw error; }
}

export function saveState(root, state) {
  const target = join(root, 'state', 'crew.json');
  const temporary = `${target}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporary, target);
}

export function logStep(root, cycleId, step, data = {}) {
  const file = join(root, 'runs', `${cycleId}.jsonl`);
  appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), cycleId, step, ...data })}\n`, { mode: 0o600 });
}

export function stableId(...parts) {
  return parts.map((part) => String(part).replace(/[^a-zA-Z0-9._-]+/g, '-')).join('--').slice(0, 180);
}

export function checkpoint(root, state, cycle, phase, data = {}) {
  cycle.phase = phase;
  cycle.updatedAt = new Date().toISOString();
  Object.assign(cycle, data);
  saveState(root, state);
  logStep(root, cycle.id, phase, data);
}

export const pathIn = (root, file) => join(root, file);
