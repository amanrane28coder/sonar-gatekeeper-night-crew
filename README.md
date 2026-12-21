# Sonar Gatekeeper Night Crew

**Omega agents + Tirion + SonarQube Cloud, working a tech-debt backlog overnight. Nothing merges unless SonarQube passes it.**

> **Demo video:** https://youtu.be/-xjEusr72u0 (2:49, unlisted). Offline proof: `npm run demo:plug-test`.
> **Full evidence dashboard:** [docs/evidence.md](docs/evidence.md) · **Morning report:** [reports/morning-report.md](reports/morning-report.md)

## The problem

Every team has a SonarQube backlog of small, safe issues: unused variables, duplicated literals, regex that can be simplified. Nobody fixes them in the daytime because each one costs a context switch. Letting an AI fix them unsupervised is just as bad: it can quietly break behavior, touch security code, or merge something no one reviewed.

This crew takes that backlog overnight under strict rules:

- SonarQube decides **what** gets fixed. Only Sonar's own open issues are used, filtered to safe rule classes with an effort of 30 minutes or less.
- Tirion does the **coding**. One narrow headless task per issue, on its own branch.
- SonarQube decides **whether it is done**. A fix is ready only when tests pass, the Sonar PR gate is `OK`, and there are zero new issues.
- A human keeps the merge button. The crew never merges, and security findings are report-only.

## Judge path: where each criterion is proven

| Criterion | What we claim | Evidence you can click |
|---|---|---|
| **Tirion + SonarQube (25)** | Tirion is the only code-writing worker at runtime. Sonar picks the issues and is the only acceptance gate. | Fixer spawns `tirion --mode build … --prompt <exact issue>` ([src/agents.js](src/agents.js)). PRs [#1](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/1), [#2](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/2), [#3](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/3) and [#4](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/4) were opened by the crew. Each has Sonar PR gate `OK` and zero new issues, and all four are merged. Main gate `OK`, 0 open issues: [SonarQube Cloud project](https://sonarcloud.io/project/overview?id=amanrane28coder_sonar-gatekeeper-night-crew). |
| **Omega (25)** | Omega defines the crew's five roles. Durable cycles resume without repeating work. | `createOmega` registers Scout, Fixer, Verifier/Reporter, Triage-wording and Report-drafting ([src/agents.js](src/agents.js)). Omega's durable `FileWorkflowRunStore` ([src/omega-handoffs.js](src/omega-handoffs.js)) persists Scout→Fixer→Verifier→Reporter handoff records and checkpoints per cycle in `state/omega-workflow-runs.json`; a restarted crew reads them back (`omega:resume` / `omega:handoff:*` log steps). Checkpointed state, stable branches and action IDs are in [src/state.js](src/state.js) and [src/crew.js](src/crew.js). Pull-the-plug proof: `npm run demo:plug-test` runs the real `runCycle` against a fake Sonar server, fake Tirion and fake `gh`, SIGKILLs the crew mid-Fixer, restarts it, and counts Tirion executions and PR-registry entries to prove no repeated work and no duplicate PR. 6h05m unattended run: [docs/evidence.md](docs/evidence.md#qualifying-unattended-run). See the [honest limits](#what-went-wrong-said-plainly) on how Omega is used. |
| **Tools together (20)** | Sonar finds the issue, Omega's roles route it, Tirion fixes it, and Sonar verifies it. | The [architecture diagram](#architecture) below. Each cycle log shows `scout → fixer → verifier → babysitter` steps with timestamps, for example [cycle 12:23Z](runs/cycle--2026-12-18T12-23.jsonl), where PRs #3 and #4 were created and verified. |
| **A real team would leave it running (20)** | Built to be safe when unattended. | Safe-issue filter, security findings report-only, every skip logged with a reason, at most 2 fixes per cycle, never auto-merges, open PRs re-verified every cycle, setup runs with `--ignore-scripts`. 13 cycles back to back with no human input: [docs/evidence.md](docs/evidence.md). |
| **Morning report** | Honest handover: failures first, at most 3 human actions. | [reports/morning-report.md](reports/morning-report.md) ([HTML](reports/morning-report.html)), plus 20 per-cycle reports in [reports/](reports/). |
| **Demo / social** | — | Demo video: https://youtu.be/-xjEusr72u0. Social: X https://x.com/AmanRane96/status/2134674176581795854 |

## Architecture

```mermaid
flowchart LR
    subgraph Sonar["SonarQube Cloud"]
        API["Issues API + quality gate API"]
    end
    subgraph Crew["Omega night crew (Node.js, 30-min cycles)"]
        S["Scout<br/>fetch issues + gate<br/>safe-class filter, rank"]
        F["Fixer<br/>one issue → one branch"]
        V["Verifier/Reporter<br/>tests + Sonar PR gate"]
        B["PR babysitter<br/>re-verify open PRs"]
        ST[("state/crew.json<br/>checkpoints<br/>runs/*.jsonl")]
    end
    T["Tirion CLI (headless)<br/>--mode build --access workspace"]
    GH["GitHub<br/>night-shift/&lt;issue&gt; PRs"]
    H["Human<br/>reads morning report<br/>presses merge"]

    API -->|open issues| S
    S -->|safe queue, max 2| F
    S -.->|security / unsafe: report-only| R
    F -->|exact rule, file:line| T
    T -->|bounded diff| F
    F -->|push + open PR, never merge| GH
    GH --> V
    API -->|PR gate OK + 0 new issues| V
    V --> R["reports/ morning report"]
    B --> API
    S & F & V --> ST
    R --> H
    H -->|merge| GH
```

## How it works

1. **Scout** calls `/api/issues/search` and `/api/qualitygates/project_status`. It queues only issues with Sonar effort of 30 minutes or less, in a safe rule class: unused code, dead code, naming, duplicated literals, type hints or simple complexity. `javascript:S8786` (regex simplification) qualifies only if the target has tests. Security hotspots, vulnerabilities and behavior bugs such as `S2189` are logged and skipped. The queue is ranked with gate-blocking issues first, then by effort.
2. **Fixer** runs Tirion headless with a prompt that contains only the exact issue key, rule, `file:line` and message. No shell is involved. It uses a fresh session per attempt, `--access workspace`, network limited to GitHub and SonarCloud, and a 30-minute timeout. If Tirion reports anything other than success, the diff is kept only if it is bounded: at most 3 files, only the issue's file plus `test/`, and 12 KB or less. It must also pass the tests. Otherwise it is discarded. Fixer pushes `night-shift/<issue-key>` and opens a PR, or reuses an open one.
3. **Verifier/Reporter** runs the tests, then polls the Sonar PR gate by PR number, retrying through HTTP 404 and `NONE` with backoff for up to 15 minutes. `READY_TO_MERGE` requires tests passing, gate `OK` and zero new issues.
4. **Babysitter** re-checks every open Night Shift PR on every cycle.
5. **Checkpointing**: after every step, `state/crew.json` is replaced atomically and `runs/<cycle>.jsonl` gets a timestamped entry. On restart, completed issues are skipped, and the stable branch and action ID mean an existing PR is reused, not duplicated.

## What went wrong, said plainly

All of this is recorded in [runs/](runs/), [reports/](reports/) and [BUILD_LOG.md](BUILD_LOG.md).

- **The first cycles produced nothing.** The cycles at 13:26, 13:30 and 13:35 IST all ended in Fixer failures and zero PRs. The root cause was a target clone without `node_modules`, so tests failed inside Tirion. We added a deterministic `setup:deps` step.
- **Tirion never reported a clean success.** All four merged fixes are logged as `tirion-incomplete-but-verified`. Tirion's own result said "incomplete", but the diff was bounded to the issue and the tests and Sonar PR gate passed. We accept fixes on that independent evidence, not on Tirion's self-report.
- **PRs #1 and #2 predate the qualifying run.** They were opened at 14:07 IST, during a first attempt that ended when the laptop slept at about 14:48 IST. We discarded that segment and did not pad it. The 6h05m run (17:53–23:58 IST, 13 cycles) opened PRs #3 and #4 and re-verified all four PRs every cycle.
- **A human merged the PRs right after the run.** The merges happened at 23:58–23:59 IST. PR #4 conflicted with #3 (same file), and a human resolved the conflict with a merge commit. Tests stayed at 15/15.
- **The main gate was `ERROR` during the run.** The crew's per-cycle reports show this. Six main-gate issues were still open after the run: S5850, S6351, S2699, S8786 and two S4036 security findings, which the crew is designed not to touch. Tirion's quota was exhausted, so another AI (Muse) fixed them directly at 00:03 IST on Dec 19 ([commit 4b3953c](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/commit/4b3953c)). This is disclosed in [BUILD_LOG.md](BUILD_LOG.md). As of Dec 20, the main gate is `OK` with 0 open issues.
- **Omega's role in the loop is limited, and the qualifying run predates the current wiring.** Omega (`@future-agi/omega-sdk`) registers the five crew roles. During the 6h05m qualifying run (Dec 18, `watch` mode) the Omega wording step was not called. Since Dec 20, every cycle — `watch` included — calls the Omega report-drafting agent on the cycle's verified facts and logs an `omega:report-drafting` step; that change postdates the qualifying run and is not claimed as part of it. Scout, Fixer and Verifier decisions remain deterministic code plus the Tirion subprocess, by design: no model guesses findings or verdicts. Since Dec 20, handoffs also persist in Omega's durable `FileWorkflowRunStore` with per-handoff checkpoints (postdates the qualifying run, not claimed as part of it); crew checkpoint durability still also uses `state/crew.json`, and Omega memory remains in-memory.
- **The README checker gives false negatives.** The cycle reports mark `npm install`, `npm ci` and the word "Node.js" in the README as `FAIL` because the checker reads them as scripts or paths. These are checker limitations, not broken docs.
- **There was a queue bug.** Completed issues were sliced off before filtering, which starved new issues. It is fixed and covered by a regression test.

## Run it

Requirements: Node.js 22.18+, Git authenticated for the target's `origin`, the `gh` CLI, the Tirion CLI on PATH, and a target repo on SonarQube Cloud. Public projects need no token.

```sh
npm install
npm test                 # 21 tests, recorded fixtures, no network, no model
npm run demo:plug-test   # offline pull-the-plug demo, no token needed
cp .env.example .env     # set TARGET_REPO and SONAR_PROJECT_KEY (SONAR_TOKEN only if private)
npm run dry-run          # Scout only: prints the ranked queue and skip reasons, writes nothing
npm run start            # one full cycle
npm run watch            # unattended cycles every 30 min (CYCLE_INTERVAL_MS, min 60s); Ctrl-C to stop
```

The target must have a clean working tree on `TARGET_BASE_BRANCH` (default `main`). The crew refuses to switch away from uncommitted changes. Do not commit `.env` or `state/`. `runs/` and `reports/` are meant to be committed, so review them before sharing. Other options are in [.env.example](.env.example): `TEST_COMMAND`, `SETUP_COMMAND` (npm installs always get `--ignore-scripts`), `TIRION_BIN`, and a second backlog via `TARGET_REPO_2`/`SONAR_PROJECT_KEY_2`.

**Operational caveats:** A killed Tirion process is checkpointed as in-progress. On restart, issue-specific work is reused or retried. Remote side effects use stable branches and repeatable pushes, but exactly-once behavior across arbitrary outages is not guaranteed, so every attempt is logged. A Scout baseline gate is never reported as fix success; only a Verifier pass on the PR counts.

## Dec 20 upgrade (post-qualifying-run, disclosed)

- Omega `AgentWorkflowRunner` now drives Scout→Fixer→Verifier→Reporter agent steps each cycle (`omega:workflow-runner` log step), checkpoints persisted in Omega's `FileWorkflowRunStore`. Agent steps are wording/triage over deterministic facts; set OMEGA_MODEL=ollama:qwen2.5-coder:7b (ollama serve; ollama pull qwen2.5-coder:7b) for a local model, echo fallback if Ollama is down; proof: docs/ollama-proof.md + runs/cycle-ollama-proof.jsonl (omega:model:ollama). findings/verdicts remain deterministic. This postdates the Dec 18 qualifying run.
- Multi-target: `TARGET_REPO_2`/`SONAR_PROJECT_KEY_2` second backlog; dry-run scouts every target. Proof: [docs/multi-target-proof.md](docs/multi-target-proof.md) — chalk fork queue ready for Dec 22, security report-only.
- `javascript:S1848` (useless object instantiation) added as test-guarded safe class.

## AI tools used: full disclosure

- **Tirion**: the main build tool, and the only code-writing worker while the crew runs. Session and prompt record: [BUILD_LOG.md](BUILD_LOG.md).
- **Omega SDK**: the agent framework for the crew's roles. The wording agents are pinned to the keyless `echo` model, so unattended runs cannot make external model calls.
- **Muse** (Meta's AI assistant): orchestration, research and packaging. On Dec 19 at 00:03 IST, after Tirion's quota was exhausted, it directly fixed the 6 remaining main-gate issues. Disclosed in [BUILD_LOG.md](BUILD_LOG.md).
- **Claude** (Anthropic, via Claude Code): on Dec 20 it audited this README against the judging criteria, cross-checked every claim against `runs/`, GitHub and the SonarQube API, and rewrote this README and [docs/evidence.md](docs/evidence.md). It changed no crew code, Sonar config or gate logic.

Runtime findings and verdicts come from the SonarQube API, test exit codes and gate polls, never from a model's opinion.

## License

[MIT](LICENSE)
