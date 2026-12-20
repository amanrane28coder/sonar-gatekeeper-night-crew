function parseEffortMinutes(effort) {
  if (typeof effort === 'number') return Number.isFinite(effort) ? effort : null;
  if (typeof effort !== 'string') return null;
  const value = effort.trim();
  if (!value) return null;
  if (/^\d+(?:\.\d+)?$/.test(value)) return Number(value);
  const units = { d: 8 * 60, h: 60, min: 1 };
  const pattern = /(\d+(?:\.\d+)?)(min|[hd])/y;
  let minutes = 0;
  let position = 0;
  let match;
  while ((match = pattern.exec(value)) !== null) {
    minutes += Number(match[1]) * units[match[2]];
    position = pattern.lastIndex;
  }
  return position === value.length && position > 0 && Number.isFinite(minutes) ? minutes : null;
}

export function parseIssues(payload) {
  if (!payload || !Array.isArray(payload.issues)) throw new TypeError('Sonar response must contain an issues array');
  return payload.issues.map((issue) => {
    if (typeof issue.key !== 'string' || typeof issue.rule !== 'string' || typeof issue.component !== 'string') {
      throw new TypeError('Sonar issue is missing key, rule, or component');
    }
    const line = Number.isInteger(issue.line) ? issue.line : null;
    return {
      key: issue.key,
      rule: issue.rule,
      component: issue.component,
      file: issue.component.split(':').slice(1).join(':') || issue.component,
      line,
      severity: String(issue.severity ?? 'INFO').toUpperCase(),
      type: String(issue.type ?? 'CODE_SMELL').toUpperCase(),
      message: String(issue.message ?? ''),
      effortMinutes: parseEffortMinutes(issue.effort),
      status: String(issue.status ?? 'OPEN').toUpperCase()
    };
  });
}

export function parseQualityGate(payload) {
  const status = payload?.projectStatus?.status;
  if (typeof status !== 'string') throw new TypeError('Sonar response must contain projectStatus.status');
  const conditions = payload.projectStatus.conditions ?? [];
  if (!Array.isArray(conditions)) throw new TypeError('Sonar quality-gate conditions must be an array');
  return { status: status.toUpperCase(), conditions: conditions.map((condition) => ({
    metric: String(condition.metric ?? 'unknown'), status: String(condition.status ?? 'ERROR').toUpperCase(),
    actual: condition.actualValue ?? null, threshold: condition.errorThreshold ?? null
  })) };
}

const SAFE_RULE_IDS = new Set(['javascript:S1128', 'javascript:S1481', 'javascript:S1144', 'javascript:S1192', 'typescript:S1128', 'typescript:S1481', 'typescript:S1144', 'typescript:S1192']);
const TEST_GUARDED_RULE_IDS = new Set(['javascript:S8786', 'javascript:S1848', 'typescript:S1848']); // regex simplification + useless object instantiation removal, only with target tests
const SAFE_RULE_NAMES = /(?:unused|dead code|naming|duplicated literal|missing type hint|complexity)/i;

export function filterSafeIssues(issues, gate, { hasTests = false } = {}) {
  const skipped = [];
  const safe = [];
  for (const issue of issues) {
    let reason = '';
    if (issue.type === 'VULNERABILITY' || issue.type === 'SECURITY_HOTSPOT' || /security hotspot|vulnerab/i.test(issue.message)) reason = 'security finding is report-only overnight';
    else if (issue.effortMinutes === null || issue.effortMinutes > 30) reason = 'Sonar effort estimate is missing or exceeds 30 minutes';
    else if (!SAFE_RULE_IDS.has(issue.rule) && !(hasTests && TEST_GUARDED_RULE_IDS.has(issue.rule)) && !SAFE_RULE_NAMES.test(`${issue.rule} ${issue.message}`)) reason = 'rule is not in the safe auto-fix classes';
    if (reason) skipped.push({ issue, reason });
    else safe.push({ ...issue, gateBlocking: gate?.status === 'ERROR' && ['BLOCKER', 'CRITICAL', 'MAJOR'].includes(issue.severity) });
  }
  safe.sort((a, b) => Number(b.gateBlocking) - Number(a.gateBlocking) || a.effortMinutes - b.effortMinutes || a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0) || a.key.localeCompare(b.key));
  return { queue: safe, skipped };
}

export function rankIssues(issues) {
  return [...issues].sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0) || a.key.localeCompare(b.key));
}

function severityRank(severity) {
  return ({ BLOCKER: 0, CRITICAL: 1, MAJOR: 2, MINOR: 3, INFO: 4 })[severity] ?? 5;
}

export async function sonarGet(baseUrl, token, endpoint, params = {}) {
  const url = new URL(endpoint, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`SonarQube API ${endpoint} returned HTTP ${response.status}`);
  return response.json();
}

export async function fetchSonarSnapshot(config, pullRequest) {
  const pullRequestParam = pullRequest ? { pullRequest } : {};
  const [issuesPayload, gatePayload] = await Promise.all([
    sonarGet(config.sonarUrl, config.sonarToken, '/api/issues/search', {
      componentKeys: config.projectKey, statuses: 'OPEN,CONFIRMED,REOPENED', ps: 500, ...pullRequestParam
    }),
    sonarGet(config.sonarUrl, config.sonarToken, '/api/qualitygates/project_status', {
      projectKey: config.projectKey, ...pullRequestParam
    })
  ]);
  return { issues: parseIssues(issuesPayload), gate: parseQualityGate(gatePayload) };
}
