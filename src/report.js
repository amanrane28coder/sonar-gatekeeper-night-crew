import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const cell = (value) => String(value ?? '').replaceAll('|', '\\|').replace(/[\r\n]+/g, ' ');

export function writeMorningReport(root, cycle) {
  const lines = [
    `# SonarQube Night Crew — ${cycle.startedAt}`, '',
    `Cycle: \`${cycle.id}\` · Target branch: \`${cycle.baseBranch}\` · Scout gate: **${cycle.snapshot?.gate?.status ?? 'NOT CHECKED'}**`, '',
    '| Issue / check | Evidence | Fix branch | Gate verdict |', '|---|---|---|---|'
  ];
  for (const issue of cycle.snapshot?.issues ?? []) {
    const result = cycle.results?.[issue.key] ?? {};
    const tests = result.test?.evidence?.map((item) => `${item.command}: exit ${item.code}`).join('; ') ?? 'tests not run';
    const evidence = `${issue.rule} ${issue.file}:${issue.line ?? '?'}; ${tests}; gate ${result.sonarGate ?? 'not checked'}; issue closed ${result.issueClosed ?? 'not checked'}`;
    lines.push(`| ${cell(issue.key)} (${cell(issue.type)} / ${cell(issue.severity)}) | ${cell(evidence)} | ${cell(result.branch ?? 'not started')} | ${cell(result.verdict ?? 'NOT VERIFIED')} |`);
  }
  if (!(cycle.snapshot?.issues?.length)) lines.push('| No open issues | Sonar API returned none | — | — |');
  for (const finding of cycle.snapshot?.deterministic?.findings ?? []) {
    lines.push(`| ${cell(finding.kind)}: ${cell(finding.value)} | ${cell(finding.evidence)} | — | ${finding.ok ? 'PASS' : 'FAIL' } |`);
  }
  lines.push('', '## Failures and limitations', '');
  const failures = cycle.failures ?? [];
  if (failures.length) for (const failure of failures) lines.push(`- ${cell(failure.issue ?? failure.step)}: ${cell(failure.error)}`);
  else lines.push('- None recorded for this cycle. This report reflects only observed API responses and completed test commands.');
  lines.push('', '');
  const actions = (cycle.failures ?? []).slice(0, 3).map((failure) => `${cell(failure.issue ?? failure.step)}: ${cell(failure.error)}`);
  lines.push('## Human actions (up to 3)', '', ...(actions.length ? actions.map((action) => `- ${action}`) : ['- No action was indicated by recorded failures.']), '', '## Handover', '', 'The night crew is handing over only what its recorded evidence supports; the human keeps the merge button.');
  const stem = `${cycle.startedAt.replace(/[:.]/g, '-')}-${cycle.id}`;
  const file = join(root, 'reports', `${stem}.md`);
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const rows = (cycle.snapshot?.issues ?? []).map((issue) => {
    const result = cycle.results?.[issue.key] ?? {};
    const evidence = `${issue.rule} ${issue.file}:${issue.line ?? '?'}; ${result.test?.passed ? 'tests passed' : 'tests not passed/observed'}; gate ${result.sonarGate ?? 'not checked'}`;
    return `<tr><td>${escapeHtml(issue.key)}</td><td>${escapeHtml(evidence)}</td><td>${escapeHtml(result.pullRequest ?? result.branch ?? '—')}</td><td>${escapeHtml(result.verdict ?? 'NOT VERIFIED')}</td></tr>`;
  }).join('') || '<tr><td colspan="4">No issues observed in the recorded snapshot</td></tr>';
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Night crew handover</title><style>body{font:16px system-ui;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#18212b}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccd2d8;padding:.6rem;text-align:left}th{background:#eaf0f5}li{margin:.4rem 0}</style><h1>SonarQube Night Crew</h1><p>Cycle ${escapeHtml(cycle.id)} · Scout gate: ${escapeHtml(cycle.snapshot?.gate?.status ?? 'NOT CHECKED')}</p><table><thead><tr><th>Issue</th><th>Evidence</th><th>PR</th><th>Gate verdict</th></tr></thead><tbody>${rows}</tbody></table><h2>Failures / skips</h2><ul>${(cycle.failures ?? []).map((f) => `<li>${escapeHtml(f.issue ?? f.step)}: ${escapeHtml(f.error)}</li>`).join('') || '<li>No recorded failures</li>'}${(cycle.snapshot?.skipped ?? []).map((s) => `<li>${escapeHtml(s.issue.key)} skipped: ${escapeHtml(s.reason)}</li>`).join('')}</ul><h2>Human actions (up to 3)</h2><ol>${actions.map((a) => `<li>${escapeHtml(a)}</li>`).join('') || '<li>No action indicated by recorded failures.</li>'}</ol><p>The night crew hands over only recorded evidence; the human keeps the merge button.</p></html>`;
  writeFileSync(file, lines.join('\n'), { mode: 0o644 });
  writeFileSync(join(root, 'reports', `${stem}.html`), html, { mode: 0o644 });
  return file;
}
