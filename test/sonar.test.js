import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseIssues, parseQualityGate, rankIssues } from '../src/sonar.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

test('parses recorded Sonar issues into stable evidence with line optional', () => {
  const issues = parseIssues(fixture('issues.json'));
  assert.equal(issues.length, 3);
  assert.deepEqual(issues[0], {
    key: 'VULN-1', rule: 'javascript:S3649', component: 'org_app:src/db.js', file: 'src/db.js', line: 12,
    severity: 'CRITICAL', type: 'VULNERABILITY', message: 'Unsafe query', status: 'OPEN'
  });
  assert.equal(issues[2].line, null);
});

test('ranks vulnerabilities and bugs before other issues deterministically', () => {
  const issues = parseIssues(fixture('issues.json'));
  assert.deepEqual(rankIssues(issues).map((issue) => issue.key), ['VULN-1', 'BUG-1', 'SMELL-1']);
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
