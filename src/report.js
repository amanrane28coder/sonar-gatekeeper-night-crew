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
  const file = join(root, 'reports', `${cycle.startedAt.replace(/[:.]/g, '-')}-${cycle.id}.md`);
  writeFileSync(file, lines.join('\n'), { mode: 0o600 });
  return file;
}
