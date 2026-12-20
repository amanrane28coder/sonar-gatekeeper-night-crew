import { join } from 'node:path';
import { FileWorkflowRunStore } from '@future-agi/omega-core';
import { createWordingAgents } from './agents.js';
import { ensureCrewDirs, logStep } from './state.js';

// Real Omega AgentWorkflowRunner execution (via app.runWorkflow) of the crew
// graph Scout -> Fixer -> Verifier -> Reporter. Agent steps are keyless
// echo-model wording/triage agents: they receive deterministic facts and
// hand them along; findings and verdicts are never model guesses. Every
// runner checkpoint is persisted to Omega's FileWorkflowRunStore, so the
// durable record is written by the runner, not hand-assembled.
export const CREW_RUNNER_WORKFLOW = {
  id: 'sonar-gatekeeper-night-crew-runner',
  name: 'Sonar Gatekeeper Night Crew (runner)',
  version: '2',
  description: 'Omega workflow runner drives Scout/Fixer/Verifier/Reporter handoffs over deterministic Sonar/Tirion facts.',
  entryNodeIds: ['scout'],
  outputNodeId: 'reporter',
  nodes: [
    { id: 'scout', kind: 'agent', label: 'Scout', config: { agentId: 'scout' } },
    { id: 'fixer', kind: 'agent', label: 'Fixer (Tirion worker)', config: { agentId: 'fixer' } },
    { id: 'verifier', kind: 'agent', label: 'Verifier', config: { agentId: 'verifier-reporter' } },
    { id: 'reporter', kind: 'agent', label: 'Reporter', config: { agentId: 'report-drafting' } }
  ],
  edges: [
    { id: 'scout-fixer', source: 'scout', target: 'fixer' },
    { id: 'fixer-verifier', source: 'fixer', target: 'verifier' },
    { id: 'verifier-reporter', source: 'verifier', target: 'reporter' }
  ]
};

export async function runCrewWorkflow(root, cycle, facts) {
  ensureCrewDirs(root);
  const store = new FileWorkflowRunStore(join(root, 'state', 'omega-workflow-runs.json'));
  const app = createWordingAgents('echo');
  const checkpoints = [];
  const output = await app.runWorkflow(CREW_RUNNER_WORKFLOW, JSON.stringify(facts), {
    sessionId: cycle.id,
    onCheckpoint: async (checkpoint) => { checkpoints.push(checkpoint); }
  });
  const record = await store.save({
    workflow: CREW_RUNNER_WORKFLOW,
    input: { input: facts, sessionId: cycle.id },
    run: {
      id: output.id, workflowId: CREW_RUNNER_WORKFLOW.id, traceId: output.traceId ?? output.id,
      status: output.status, startedAt: output.startedAt ?? cycle.startedAt, endedAt: output.endedAt ?? new Date().toISOString(),
      supersteps: output.supersteps ?? output.steps?.length ?? 0,
      output: { status: output.status }, steps: output.steps ?? [], checkpoints: output.checkpoints ?? checkpoints
    },
    metadata: { cycleId: cycle.id, threadId: cycle.id, runner: 'AgentWorkflowRunner', model: 'echo' }
  });
  const summary = {
    runner: 'AgentWorkflowRunner', model: 'echo', status: output.status,
    steps: (output.steps ?? []).map((s) => ({ nodeId: s.nodeId, status: s.status })),
    checkpoints: (output.checkpoints ?? checkpoints).length, runId: record.run.id
  };
  logStep(root, cycle.id, 'omega:workflow-runner', summary);
  return summary;
}
