import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseIssues, parseQualityGate, rankIssues, filterSafeIssues } from '../src/sonar.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

test('parses recorded Sonar issues into stable evidence with line optional', () => {
  const issues = parseIssues(fixture('issues.json'));
  assert.equal(issues.length, 3);
  assert.deepEqual(issues[0], {
    key: 'VULN-1', rule: 'javascript:S3649', component: 'org_app:src/db.js', file: 'src/db.js', line: 12,
    severity: 'CRITICAL', type: 'VULNERABILITY', message: 'Unsafe query', effortMinutes: null, status: 'OPEN'
  });
  assert.equal(issues[2].line, null);
  assert.equal(issues[0].effortMinutes, null);
});

test('ranks vulnerabilities and bugs before other issues deterministically', () => {
  const issues = parseIssues(fixture('issues.json'));
  assert.deepEqual(rankIssues(issues).map((issue) => issue.key), ['VULN-1', 'BUG-1', 'SMELL-1']);
});

test('queues only safe low-effort issues and reports every skip reason', () => {
  const issues = [
    { key: 'SAFE-1', rule: 'javascript:S1192', type: 'CODE_SMELL', severity: 'MAJOR', effortMinutes: 20, file: 'a.js', line: 1 },
    { key: 'SAFE-2', rule: 'unused-variable', type: 'CODE_SMELL', severity: 'MINOR', effortMinutes: 5, file: 'b.js', line: 2 },
    { key: 'TOO-LONG', rule: 'javascript:S1192', type: 'CODE_SMELL', effortMinutes: 31, message: '', file: 'c.js' },
    { key: 'VULN', rule: 'javascript:S3649', type: 'VULNERABILITY', effortMinutes: 1, message: '', file: 'd.js' },
    { key: 'UNKNOWN', rule: 'javascript:S9999', type: 'CODE_SMELL', effortMinutes: 1, message: '', file: 'e.js' }
  ];
  const result = filterSafeIssues(issues, { status: 'ERROR' });
  assert.deepEqual(result.queue.map((issue) => issue.key), ['SAFE-1', 'SAFE-2']);
  assert.equal(result.queue[0].gateBlocking, true);
  assert.equal(result.skipped.length, 3);
  assert.match(result.skipped[0].reason, /30 minutes/);
  assert.match(result.skipped[1].reason, /report-only/);
  assert.match(result.skipped[2].reason, /safe auto-fix/);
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
