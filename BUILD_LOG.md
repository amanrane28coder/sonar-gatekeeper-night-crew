# Build log

This repository's main build tool is Tirion. The project history available in this workspace does not include per-session transcripts or prompt records, so this log does not invent session counts or prompts. The following entry records the documented build work represented by the current checkout; exact interactive prompts were not retained.

| Session | Prompt / task | Work represented |
|---|---|---|
| Workspace build (session details unavailable) | Implement the Night Shift hackathon crew: deterministic Sonar issue triage, bounded Tirion fixes, PR verification, checkpoints, reports, and tests. | Node.js crew, Sonar/GitHub integrations, safe-issue filter, checkpointed cycle, and test fixtures. |
| Current refinement | Make public Sonar auth optional, committable run/report artifacts, richer report output, and judge reproduction documentation. | Changes in this checkout; no transcript available. |
| Safe triage and loop termination | Add test-guarded JavaScript S8786 safe triage while keeping S2189 behavior bugs and vulnerabilities outside automatic safe classes; correct watch-loop termination. | Added S8786 eligibility only for targets containing tests, documented the tests-plus-Sonar-PR-gate rationale, and added fixtures/tests proving S2189 is excluded. The watch loop now terminates when its optional AbortSignal is aborted while preserving periodic cycles otherwise; a test proves an already-aborted signal returns without entering another cycle. |
| Fixer recovery | Recover from incomplete Tirion results without blocking the issue cycle; preserve final diagnostics and clean work before branch changes. | Bounded target diffs are independently tested and recorded as tirion-incomplete-but-verified when passing; failed/unbounded changes are discarded. Parses top-level Tirion result diagnostics, starts a fresh non-resumed session per attempt, always returns the target repository to its base branch after an issue attempt, and logs test-output tails on failure. Added regression tests. |
| Target dependency setup | Ensure a clean target clone can run its first test/fix in each cycle without lifecycle scripts. | Added once-per-cycle `setup:deps` detection and results logging: `npm ci --ignore-scripts` with a lockfile, otherwise `npm install --ignore-scripts`; `SETUP_COMMAND` provides an override and npm installs always retain `--ignore-scripts`. |

| Live proof-cycle verifier recovery | Retry Sonar PR-gate HTTP 404 and status NONE as not-ready states, log each poll status, and re-verify open Night Shift PRs every cycle so verdicts follow the current gate. | Verifier polling uses bounded exponential backoff for up to 15 minutes; added an HTTP-404 → NONE → OK regression test. |
| Queue progress fix | Filter completed/READY_TO_MERGE issues before applying the two-fixes-per-cycle limit, without changing babysitter re-verification of open PRs. | Added a regression test with four queued issues and the first two completed, proving the next two are selected. |

Tirion is the main build tool. See README for disclosure of additional research/orchestration tools; none are claimed unless actually used and documented by the maintainers.

## Dec 19, 2026 — main gate fix (other AI disclosure)
Tirion ChatGPT quota exhausted (resets Dec 22, 20:54 IST), so Muse fixed the 6 remaining main-gate issues directly: S5850, S6351, S2699, S8786, S4036 x2. Tests 15/15, plug-test PASS.
