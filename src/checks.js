import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

const COMMAND_RE = /\b(npm\s+(?:run\s+)?([\w:-]+)|pnpm\s+(?:run\s+)?([\w:-]+)|yarn\s+(?:run\s+)?([\w:-]+))\b/g;
const FILE_RE = /(?:`|\b)([\w./-]+)(?:`|\b)/g;
const FILE_EXTENSION_RE = /\.(?:js|mjs|cjs|ts|tsx|jsx|json|md|yml|yaml)$/;

export function checkReadme(root) {
  const readme = join(root, 'README.md');
  if (!existsSync(readme)) return { findings: [{ kind: 'readme', value: 'README.md', ok: false, evidence: 'README.md is missing' }] };
  const text = readFileSync(readme, 'utf8');
  let scripts = {};
  const packageFile = join(root, 'package.json');
  try { scripts = JSON.parse(readFileSync(packageFile, 'utf8')).scripts ?? {}; }
  catch { /* Record as deterministic evidence below when README documents a command. */ }
  const findings = [];
  for (const match of text.matchAll(COMMAND_RE)) {
    const raw = match[1];
    const script = match[2] ?? match[3] ?? match[4];
    const ok = Object.hasOwn(scripts, script);
    findings.push({ kind: 'command', value: raw.trim(), ok, evidence: ok
      ? `package.json scripts contains ${script}` : `package.json scripts does not contain ${script}` });
  }
  const seen = new Set();
  for (const match of text.matchAll(FILE_RE)) {
    const relative = match[1];
    if (!FILE_EXTENSION_RE.test(relative) || seen.has(relative) || relative.startsWith('http')) continue;
    seen.add(relative);
    if (relative.includes('*') || relative.includes('{')) continue;
    const candidate = resolve(root, relative);
    const safe = candidate === root || candidate.startsWith(`${resolve(root)}${sep}`);
    const ok = safe && existsSync(candidate);
    findings.push({ kind: 'file', value: relative, ok, evidence: ok ? 'path exists on disk' : safe ? 'path does not exist on disk' : 'path escapes target repository' });
  }
  return { findings };
}

export function testCommandList(config) {
  return config.testCommand.split(/\s*&&\s*/).map((command) => command.trim()).filter(Boolean);
}
