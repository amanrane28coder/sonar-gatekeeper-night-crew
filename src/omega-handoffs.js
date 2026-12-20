import { join } from 'node:path';
import { FileWorkflowRunStore } from '@future-agi/omega-core';
import { logStep } from './state.js';

// Omega durable workflow: Scout -> Fixer -> Verifier -> Reporter.
// Handoff records and checkpoints persist in Omega's FileWorkflowRunStore
// (state/omega-workflow-runs.json), so a restarted crew reads back which
// handoffs already happened instead of trusting in-memory state.
// Payloads are deterministic facts only; no model guesses findings/verdicts.
export const CREW_WORKFLOW = {
  id: 'sonar-gatekeeper-night-crew',
  name: 'Sonar Gatekeeper Night Crew',
  version: '1',
  description: 'Scout hands safe Sonar issues to Fixer/Tirion, Verifier checks tests and the Sonar PR gate, Reporter writes the morning report.',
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

export function omegaStore(root) {
  return new FileWorkflowRunStore(join(root, 'state', 'omega-workflow-runs.json'));
}

export const omegaRunId = (cycleId) => `omega-${cycleId}`;

export async function readOmegaHandoffs(root, cycleId) {
  const record = await omegaStore(root).get(omegaRunId(cycleId));
  if (!record) return { record: null, handoffs: [], completedNodeIds: [] };
  const handoffs = (record.run.steps ?? []).map((step) => step.output).filter(Boolean);
  const completedNodeIds = record.run.checkpoints?.at(-1)?.completedNodeIds ?? [];
  return { record, handoffs, completedNodeIds };
}

export async function recordOmegaHandoff(root, cycle, from, to, payload = {}) {
  const store = omegaStore(root);
  const runId = omegaRunId(cycle.id);
  const existing = await store.get(runId);
  const now = new Date().toISOString();
  const handoff = { from, to, at: now, ...payload };
  const steps = [...(existing?.run.steps ?? []), {
    nodeId: from, kind: 'agent', status: 'succeeded',
    superstep: existing?.run.steps?.length ?? 0,
    startedAt: now, endedAt: now, input: { cycleId: cycle.id }, output: handoff
  }];
  const completedNodeIds = [...new Set([...(existing?.run.checkpoints?.at(-1)?.completedNodeIds ?? []), from])];
  const checkpoint = {
    id: `${runId}-cp-${steps.length}`, phase: to === 'complete' ? 'finished' : 'waiting',
    superstep: steps.length - 1, createdAt: now, completedNodeIds,
    scheduledNodeIds: [], matchedEdgeIds: [`${from}-${to}`],
    nextNodeIds: to === 'complete' ? [] : [to],
    state: { cycleId: cycle.id, lastHandoff: handoff }
  };
  const record = await store.save({
    workflow: CREW_WORKFLOW,
    input: { input: { cycleId: cycle.id }, sessionId: cycle.id },
    run: {
      id: runId, workflowId: CREW_WORKFLOW.id,
      traceId: existing?.run.traceId ?? runId,
      status: to === 'complete' ? 'succeeded' : 'waiting',
      startedAt: existing?.run.startedAt ?? cycle.startedAt ?? now,
      endedAt: now, supersteps: steps.length,
      output: handoff, steps,
      checkpoints: [...(existing?.run.checkpoints ?? []), checkpoint]
    },
    metadata: { cycleId: cycle.id, threadId: cycle.id }
  });
  logStep(root, cycle.id, `omega:handoff:${from}->${to}`, { runId, checkpointId: checkpoint.id, completedNodeIds, ...payload });
  return record;
}
