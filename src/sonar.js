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

export function rankIssues(issues) {
  const priority = (issue) => issue.type === 'VULNERABILITY' ? 0 : issue.type === 'BUG' ? 1 : 2;
  return [...issues].sort((a, b) => priority(a) - priority(b)
    || severityRank(a.severity) - severityRank(b.severity)
    || a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0) || a.key.localeCompare(b.key));
}

function severityRank(severity) {
  return ({ BLOCKER: 0, CRITICAL: 1, MAJOR: 2, MINOR: 3, INFO: 4 })[severity] ?? 5;
}

export async function sonarGet(baseUrl, token, endpoint, params = {}) {
  const url = new URL(endpoint, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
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
