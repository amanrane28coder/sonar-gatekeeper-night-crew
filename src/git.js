import { spawn } from 'node:child_process';

export function git(cwd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, { cwd, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => code === 0 ? resolve(stdout.trim()) : reject(new Error(`git ${args[0]} failed (${code}): ${stderr.trim()}`)));
  });
}

export function gh(cwd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn('gh', args, { cwd, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => code === 0 ? resolve(stdout.trim()) : reject(new Error(`gh ${args[0]} failed (${code}): ${stderr.trim()}`)));
  });
}

export async function ensureFixBranch(repo, baseBranch, branch, stableId) {
  const current = await git(repo, ['branch', '--show-current']);
  const dirty = await git(repo, ['status', '--porcelain']);
  if (current !== branch && dirty) throw new Error(`Refusing to switch from ${current} with uncommitted changes`);
  const existing = await git(repo, ['branch', '--list', branch]);
  if (existing) { if (current !== branch) await git(repo, ['switch', branch]); return; }
  if (current !== baseBranch) throw new Error(`Expected ${baseBranch} before creating ${branch}, found ${current}`);
  await git(repo, ['switch', '-c', branch, baseBranch]);
  void stableId;
}

export async function checkoutBase(repo, baseBranch) {
  if (await git(repo, ['status', '--porcelain'])) await git(repo, ['checkout', '--', '.']);
  const current = await git(repo, ['branch', '--show-current']);
  if (current !== baseBranch) await git(repo, ['switch', baseBranch]);
}

export async function runTests(config) {
  const commands = config.testCommand.split(/\s*&&\s*/).filter(Boolean);
  const evidence = [];
  for (const raw of commands) {
    const words = raw.trim().split(/\s+/);
    const [command, ...args] = words;
    const result = await new Promise((resolve) => {
      const child = spawn(command, args, { cwd: config.targetRepo, shell: false, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = ''; let stderr = '';
      child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
      child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
      child.once('error', (error) => resolve({ code: null, error: error.message, stdout, stderr }));
      child.once('close', (code) => resolve({ code, stdout, stderr }));
    });
    evidence.push({ command: raw, ...result });
    if (result.code !== 0) break;
  }
  return { passed: evidence.length === commands.length && evidence.every((item) => item.code === 0), evidence };
}
