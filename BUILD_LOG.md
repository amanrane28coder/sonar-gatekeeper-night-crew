# Build log

This repository's main build tool is Tirion. The table below is taken from `tirion sessions list` on Dec 20, 2026 (handles, aliases, status, start day and event counts as reported by Tirion; task summaries shortened, no prompt transcripts reproduced). 12 sessions: 11 completed, 1 failed (quota exhausted, see Dec 19 note below).

| Handle | Alias | Status | Started | Events | Task summary |
|---|---|---|---|---|---|
| sess_1af5fed671d1d81d | night-shift-pr-gate-correction | completed | Dec 18 | 178 | PR-gate flow correction: Sonar analyzes main + PRs only, reuse open PR per branch, honest pre-merge verdict, post-merge confirmation, headless Tirion invocation, MIT LICENSE. |
| sess_119819ef8fbd4514 | night-shift-safe-issue-filter | completed | Dec 18 | 158 | Safe-issue filter (effort ≤30 min, safe classes, security report-only, skip reasons, ranking, cap 2/cycle), second target config, dry-run mode. |
| sess_c081b4b9a5d43212 | night-shift-win-refinement | completed | Dec 18 | 228 | Win refinement: token-optional Sonar, committable runs/reports, PR babysitter, morning report MD+HTML, BUILD_LOG, one-command plug-test. |
| sess_393e1a61343ec37f | night-shift-effort-fix | completed | Dec 18 | 106 | Parse Sonar effort duration strings ("20min", "1h30min") in safe-issue filter. |
| sess_324fc7f0c6bc8048 | night-shift-safe-classes | completed | Dec 18 | 190 | Add test-guarded javascript:S8786 safe class; keep S2189 report-only for crew, fix it as build work. |
| sess_42145dd02f709cf8 | night-shift-fixer-resilience | completed | Dec 18 | 109 | Fixer resilience: bounded incomplete diff + passing tests proceeds as tirion-incomplete-but-verified; otherwise discard and continue. |
| sess_5bc352906b875350 | night-shift-fixer-diagnosis | completed | Dec 18 | 110 | Parse top-level final_text/stop_reason; fresh Tirion session per attempt; always return target to base branch; log test tails. |
| sess_f0ac72bb5b09d4cf | night-shift-target-setup | completed | Dec 18 | 162 | Deterministic target setup: npm ci/install --ignore-scripts when node_modules missing, logged as setup:deps. |
| sess_2dfa9550d9853c68 | night-shift-gate-404-retry | completed | Dec 18 | 135 | Verifier polls through Sonar PR-gate HTTP 404 / NONE with backoff; babysitter re-verifies open PRs each cycle. |
| sess_940e4ec214cdfcb1 | (none) | completed | Dec 18 | 346 | Build Omega SonarQube night crew agents (initial crew build). |
| sess_c1cbac2a782d0932 | night-shift-queue-slice | completed | Dec 18 | 78 | Fix queue slice bug: filter READY_TO_MERGE before capping at 2 fixes/cycle; regression test. |
| sess_f97118a155ca9e2c | night-shift-main-gate | failed | Dec 19 | 13 | Fix 6 main-gate issues (S2699, S5850, S6351, S8786, S4036 x2). Failed: Tirion quota exhausted; fixed by other AI, disclosed below. |

| Session | Prompt / task | Work represented |
|---|---|---|
| Current refinement | Make public Sonar auth optional, committable run/report artifacts, richer report output, and judge reproduction documentation. | Changes in this checkout; no transcript available. |
| Safe triage and loop termination | Add test-guarded JavaScript S8786 safe triage while keeping S2189 behavior bugs and vulnerabilities outside automatic safe classes; correct watch-loop termination. | Added S8786 eligibility only for targets containing tests, documented the tests-plus-Sonar-PR-gate rationale, and added fixtures/tests proving S2189 is excluded. The watch loop now terminates when its optional AbortSignal is aborted while preserving periodic cycles otherwise; a test proves an already-aborted signal returns without entering another cycle. |
| Fixer recovery | Recover from incomplete Tirion results without blocking the issue cycle; preserve final diagnostics and clean work before branch changes. | Bounded target diffs are independently tested and recorded as tirion-incomplete-but-verified when passing; failed/unbounded changes are discarded. Parses top-level Tirion result diagnostics, starts a fresh non-resumed session per attempt, always returns the target repository to its base branch after an issue attempt, and logs test-output tails on failure. Added regression tests. |
| Target dependency setup | Ensure a clean target clone can run its first test/fix in each cycle without lifecycle scripts. | Added once-per-cycle `setup:deps` detection and results logging: `npm ci --ignore-scripts` with a lockfile, otherwise `npm install --ignore-scripts`; `SETUP_COMMAND` provides an override and npm installs always retain `--ignore-scripts`. |

| Live proof-cycle verifier recovery | Retry Sonar PR-gate HTTP 404 and status NONE as not-ready states, log each poll status, and re-verify open Night Shift PRs every cycle so verdicts follow the current gate. | Verifier polling uses bounded exponential backoff for up to 15 minutes; added an HTTP-404 → NONE → OK regression test. |
| Queue progress fix | Filter completed/READY_TO_MERGE issues before applying the two-fixes-per-cycle limit, without changing babysitter re-verification of open PRs. | Added a regression test with four queued issues and the first two completed, proving the next two are selected. |

Tirion is the main build tool. See README for disclosure of additional research/orchestration tools; none are claimed unless actually used and documented by the maintainers.

## Dec 19, 2026 — main gate fix (other AI disclosure)
Tirion ChatGPT quota exhausted (resets Dec 22, 20:54 IST), so Muse fixed the 6 remaining main-gate issues directly: S5850, S6351, S2699, S8786, S4036 x2. Tests 15/15, plug-test PASS.
