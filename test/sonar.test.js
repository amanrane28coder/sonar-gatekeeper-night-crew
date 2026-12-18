import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseIssues, parseQualityGate, rankIssues, filterSafeIssues } from '../src/sonar.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

test('parses recorded Sonar issues into stable evidence with line optional', () => {
  const issues = parseIssues(fixture('issues.json'));
  assert.equal(issues.length, 5);
  assert.deepEqual(issues[0], {
    key: 'VULN-1', rule: 'javascript:S3649', component: 'org_app:src/db.js', file: 'src/db.js', line: 12,
    severity: 'CRITICAL', type: 'VULNERABILITY', message: 'Unsafe query', effortMinutes: null, status: 'OPEN'
  });
  assert.equal(issues[2].line, null);
  assert.equal(issues[0].effortMinutes, null);
  assert.equal(issues[1].effortMinutes, 20);
  assert.equal(issues[2].effortMinutes, 90);
});

test('parses Sonar effort durations and numeric values', () => {
  const issues = parseIssues({ issues: [
    { key: 'MINUTES', rule: 'x', component: 'p:a.js', effort: '20min' },
    { key: 'COMPOUND', rule: 'x', component: 'p:b.js', effort: '1h30min' },
    { key: 'DAYS', rule: 'x', component: 'p:c.js', effort: '2d' },
    { key: 'NUMBER', rule: 'x', component: 'p:d.js', effort: 12 },
    { key: 'BAD', rule: 'x', component: 'p:e.js', effort: 'unknown' }
  ] });
  assert.deepEqual(issues.map(({ effortMinutes }) => effortMinutes), [20, 90, 960, 12, null]);
});

test('ranks vulnerabilities and bugs before other issues deterministically', () => {
  const issues = parseIssues(fixture('issues.json'));
  assert.deepEqual(rankIssues(issues).map((issue) => issue.key), ['VULN-1', 'BUG-1', 'LOOP-1', 'REGEX-1', 'SMELL-1']);
});

test('queues only safe low-effort issues and reports every skip reason', () => {
  const issues = [
    { key: 'SAFE-1', rule: 'javascript:S1192', type: 'CODE_SMELL', severity: 'MAJOR', effortMinutes: 20, file: 'a.js', line: 1 },
    { key: 'SAFE-2', rule: 'unused-variable', type: 'CODE_SMELL', severity: 'MINOR', effortMinutes: 5, file: 'b.js', line: 2 },
    { key: 'TOO-LONG', rule: 'javascript:S1192', type: 'CODE_SMELL', effortMinutes: 31, message: '', file: 'c.js' },
    { key: 'VULN', rule: 'javascript:S3649', type: 'VULNERABILITY', effortMinutes: 1, message: '', file: 'd.js' },
    { key: 'REGEX', rule: 'javascript:S8786', type: 'CODE_SMELL', effortMinutes: 1, message: 'Simplify this regular expression', file: 'f.js' },
    { key: 'LOOP', rule: 'javascript:S2189', type: 'BUG', effortMinutes: 1, message: 'Loop invariant', file: 'g.js' },
    { key: 'UNKNOWN', rule: 'javascript:S9999', type: 'CODE_SMELL', effortMinutes: 1, message: '', file: 'e.js' }
  ];
  const result = filterSafeIssues(issues, { status: 'ERROR' }, { hasTests: true });
  assert.deepEqual(result.queue.map((issue) => issue.key), ['SAFE-1', 'REGEX', 'SAFE-2']);
  assert.equal(result.queue[0].gateBlocking, true);
  assert.equal(result.skipped.length, 4);
  assert.match(result.skipped[0].reason, /30 minutes/);
  assert.match(result.skipped[1].reason, /report-only/);
  assert.match(result.skipped.find(({ issue }) => issue.key === 'LOOP').reason, /safe auto-fix/);
  assert.match(result.skipped.find(({ issue }) => issue.key === 'UNKNOWN').reason, /safe auto-fix/);
  assert.deepEqual(filterSafeIssues([issues.find(({ key }) => key === 'REGEX')], { status: 'OK' }).queue, []);
  assert.match(filterSafeIssues([issues.find(({ key }) => key === 'REGEX')], { status: 'OK' }).skipped[0].reason, /safe auto-fix/);
});

test('parses quality gate status and conditions without inventing defaults', () => {
  assert.deepEqual(parseQualityGate(fixture('quality-gate.json')), {
    status: 'ERROR', conditions: [
      { metric: 'new_security_rating', status: 'ERROR', actual: '5', threshold: '1' },
      { metric: 'new_bugs', status: 'OK', actual: '0', threshold: '0' }
    ]
  });
});

test('rejects malformed Sonar response shapes', () => {
  assert.throws(() => parseIssues({ issues: [{ key: 'missing-rule' }] }), /missing key, rule, or component/);
  assert.throws(() => parseQualityGate({}), /projectStatus.status/);
});
