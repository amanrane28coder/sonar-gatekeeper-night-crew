# Omega evidence

Omega is the crew framework: roles, workflow routing, durable handoffs and wording agents. Findings and verdicts stay deterministic — Sonar API, test exit codes and gate polls decide; no model guesses a verdict.

## Roles and handoffs

Scout → Fixer → Verifier → Reporter, plus triage/report-drafting wording agents, registered in [src/agents.js](../src/agents.js). Since Dec 20, Omega `AgentWorkflowRunner` drives those steps each cycle ([src/omega-workflow.js](../src/omega-workflow.js), log step `omega:workflow-runner`).

Durable handoffs persist through Omega `FileWorkflowRunStore` in [src/omega-handoffs.js](../src/omega-handoffs.js): each Scout→Fixer→Verifier→Reporter handoff writes a checkpoint and an `omega:handoff:<from>-><to>` log step with run/checkpoint IDs. A restarted crew reads prior handoffs back and logs `omega:resume` with completed node IDs, so finished steps are not repeated. Crew state also checkpoints atomically in `state/crew.json`; stable branches/action IDs stop duplicate PRs.

## Timeline, honestly

| When | Omega state |
|---|---|
| Dec 18 qualifying run, 6h05m / 13 cycles | Omega roles registered; wording step not called in watch mode. This run proves unattended Sonar→Tirion→gate operation, not Omega model use. |
| Dec 20 PR #6/#7/#8 | Report-drafting every cycle, durable `FileWorkflowRunStore` handoffs/checkpoints/resume, then `AgentWorkflowRunner` driving Scout→Fixer→Verifier→Reporter. Post-qualifying, disclosed. |
| Dec 20 PR #9 | Local Ollama wording: `OMEGA_MODEL=ollama:qwen2.5-coder:7b`, zero API credits, echo fallback if Ollama is down. Proof log [runs/cycle-ollama-proof.jsonl](../runs/cycle-ollama-proof.jsonl) contains `omega:model:ollama` with provider/model/timestamp/generated wording; setup in [ollama-proof.md](ollama-proof.md). |

## Judge checks

- Code: [src/agents.js](../src/agents.js), [src/omega-workflow.js](../src/omega-workflow.js), [src/omega-handoffs.js](../src/omega-handoffs.js), [src/crew.js](../src/crew.js)
- Restart without tokens/quota: `npm run demo:plug-test` (fake Sonar/Tirion/gh, real `runCycle`, SIGKILL mid-Fixer; see [real-integration-proof.md](real-integration-proof.md) for real-vs-fake split)
- Local model setup: `ollama serve`, `ollama pull qwen2.5-coder:7b`, `OMEGA_MODEL=ollama:qwen2.5-coder:7b`. Default echo keeps judge plug-test keyless.
