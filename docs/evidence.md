# Evidence dashboard

Every number on this page comes from a file in this repo, from GitHub, or from the public SonarQube Cloud API. If a claim has no link, it does not belong here. Back to the [README](../README.md).

## At a glance

| Item | Value | Source |
|---|---|---|
| Qualifying unattended run | 6h05m, 12:23:09Z → 18:28:06Z on Dec 18 (17:53 → 23:58 IST), 13 cycles | [first](../runs/cycle--2026-12-18T12-23.jsonl) and [last](../runs/cycle--2026-12-18T18-28.jsonl) cycle logs |
| PRs opened by the crew | 4 (#1, #2 before the run; #3, #4 during it) | [#1](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/1) · [#2](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/2) · [#3](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/3) · [#4](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/4) |
| Sonar PR gate on each PR | `OK`, zero new issues | `babysitter:<n>:ready_to_merge` entries with `"gate":"OK","zeroNewIssues":true` in every run-window log |
| Merged by | a human, 23:58–23:59 IST Dec 18 (the crew never merges) | PR pages above |
| Main quality gate | `OK`, 0 open issues (checked Dec 20) | [SonarQube Cloud](https://sonarcloud.io/project/overview?id=amanrane28coder_sonar-gatekeeper-night-crew) · [gate API](https://sonarcloud.io/api/qualitygates/project_status?projectKey=amanrane28coder_sonar-gatekeeper-night-crew) |
| Tests | 21/21 pass (15 at qualifying run; verified Dec 21, npm test 21 pass / 0 fail) | `npm test` ([test/](../test/)) |
| Restart safety | PASS: real `runCycle` SIGKILLed mid-Fixer, restarted, counted 1 Tirion execution and 1 PR in the fake registry | `npm run demo:plug-test` ([scripts/demo-plug-test](../scripts/demo-plug-test)) |
| Morning report | failures listed first, 3 human actions | [morning-report.md](../reports/morning-report.md) · [HTML](../reports/morning-report.html) |
| Demo video | https://youtu.be/-xjEusr72u0 | 2:49, unlisted |

## Architecture

```mermaid
sequenceDiagram
    autonumber
    participant SQ as SonarQube Cloud
    participant S as Scout (Omega role)
    participant F as Fixer (Omega role)
    participant T as Tirion CLI
    participant GH as GitHub
    participant V as Verifier / Babysitter
    participant H as Human

    S->>SQ: issues/search + qualitygates/project_status
    SQ-->>S: open issues, gate
    S->>S: safe-class filter, effort ≤ 30 min, rank, max 2
    Note over S: security / behavior bugs → logged skip (report-only)
    S->>F: issue key, rule, file:line
    F->>T: headless --mode build, exact issue prompt
    T-->>F: diff + result (bounded check if not success)
    F->>GH: push night-shift/<issue>, open or reuse PR
    V->>V: run tests
    V->>SQ: PR gate by PR number (retry 404 / NONE ≤ 15 min)
    SQ-->>V: OK + 0 new issues → READY_TO_MERGE
    V->>H: reports/ morning report
    H->>GH: merge (crew never merges)
```

## Qualifying unattended run

These are the cycles inside the 6h05m window. Columns:

- **Skipped**: Sonar issues logged as `scout:skipped` with a reason. These were 2 security findings ("report-only overnight") and 3 outside the safe classes.
- **Fixer fails**: `fixer:*:failed` steps.
- **Newly verified**: issues the Verifier marked `ready_to_merge` in that cycle.
- **Babysat PRs**: open PRs that were re-verified with gate `OK`.

| Cycle (UTC / IST) | Run log | Report | Skipped | Fixer fails | Newly verified | Babysat PRs |
|---|---|---|---|---|---|---|
| 12:23Z / 17:53 IST | [log](../runs/cycle--2026-12-18T12-23.jsonl) | [report](../reports/2026-12-18T12-23-09-841Z-cycle--2026-12-18T12-23.md) | 5 | 0 | AaKIGe6CySPh-vWxpy0O (PR #4), AaKITM34-VKkIeIne9yK (PR #3) | #1, #2 |
| 12:55Z / 18:25 IST | [log](../runs/cycle--2026-12-18T12-55.jsonl) | [report](../reports/2026-12-18T12-55-33-165Z-cycle--2026-12-18T12-55.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 13:25Z / 18:55 IST | [log](../runs/cycle--2026-12-18T13-25.jsonl) | [report](../reports/2026-12-18T13-25-35-285Z-cycle--2026-12-18T13-25.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 13:55Z / 19:25 IST | [log](../runs/cycle--2026-12-18T13-55.jsonl) | [report](../reports/2026-12-18T13-55-36-996Z-cycle--2026-12-18T13-55.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 14:25Z / 19:55 IST | [log](../runs/cycle--2026-12-18T14-25.jsonl) | [report](../reports/2026-12-18T14-25-39-146Z-cycle--2026-12-18T14-25.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 14:55Z / 20:25 IST | [log](../runs/cycle--2026-12-18T14-55.jsonl) | [report](../reports/2026-12-18T14-55-40-894Z-cycle--2026-12-18T14-55.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 15:25Z / 20:55 IST | [log](../runs/cycle--2026-12-18T15-25.jsonl) | [report](../reports/2026-12-18T15-25-43-229Z-cycle--2026-12-18T15-25.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 15:55Z / 21:25 IST | [log](../runs/cycle--2026-12-18T15-55.jsonl) | [report](../reports/2026-12-18T15-55-46-790Z-cycle--2026-12-18T15-55.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 16:25Z / 21:55 IST | [log](../runs/cycle--2026-12-18T16-25.jsonl) | [report](../reports/2026-12-18T16-25-49-126Z-cycle--2026-12-18T16-25.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 16:55Z / 22:25 IST | [log](../runs/cycle--2026-12-18T16-55.jsonl) | [report](../reports/2026-12-18T16-55-52-555Z-cycle--2026-12-18T16-55.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 17:25Z / 22:55 IST | [log](../runs/cycle--2026-12-18T17-25.jsonl) | [report](../reports/2026-12-18T17-25-54-926Z-cycle--2026-12-18T17-25.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 17:55Z / 23:25 IST | [log](../runs/cycle--2026-12-18T17-55.jsonl) | [report](../reports/2026-12-18T17-55-58-565Z-cycle--2026-12-18T17-55.md) | 5 | 0 | — | #1, #2, #3, #4 |
| 18:28Z / 23:58 IST | [log](../runs/cycle--2026-12-18T18-28.jsonl) | [report](../reports/2026-12-18T18-28-03-425Z-cycle--2026-12-18T18-28.md) | 5 | 0 | — | #1, #2, #3, #4 |

## Earlier attempt (not counted toward the 6h05m)

The laptop slept after the 14:47 IST cycle. That segment was discarded, not padded.

| Cycle (UTC / IST) | Run log | Report | Skipped | Fixer fails | Newly verified | Babysat PRs |
|---|---|---|---|---|---|---|
| 07:56Z / 13:26 IST | [log](../runs/cycle--2026-12-18T07-56.jsonl) | [report](../reports/2026-12-18T07-56-34-797Z-cycle--2026-12-18T07-56.md) | 3 | 2 | — | — |
| 08:00Z / 13:30 IST | [log](../runs/cycle--2026-12-18T08-00.jsonl) | [report](../reports/2026-12-18T08-00-31-945Z-cycle--2026-12-18T08-00.md) | 5 | 3 | — | — |
| 08:05Z / 13:35 IST | [log](../runs/cycle--2026-12-18T08-05.jsonl) | [report](../reports/2026-12-18T08-05-12-258Z-cycle--2026-12-18T08-05.md) | 5 | 4 | — | — |
| 08:37Z / 14:07 IST | [log](../runs/cycle--2026-12-18T08-37.jsonl) | [report](../reports/2026-12-18T08-37-16-326Z-cycle--2026-12-18T08-37.md) | 5 | 2 | — (PRs #1, #2 opened) | — |
| 08:47Z / 14:17 IST | [log](../runs/cycle--2026-12-18T08-47.jsonl) | [report](../reports/2026-12-18T08-47-49-870Z-cycle--2026-12-18T08-47.md) | 5 | 0 | AaKIGe7jySPh-vWxpy0Q (PR #1), AaKIGe7hySPh-vWxpy0P (PR #2) | — |
| 09:17Z / 14:47 IST | [log](../runs/cycle--2026-12-18T09-17.jsonl) | [report](../reports/2026-12-18T09-17-59-270Z-cycle--2026-12-18T09-17.md) | 5 | 0 | — | #1, #2 |
| 12:20Z / 17:50 IST | [log](../runs/cycle--2026-12-18T12-20.jsonl) | [report](../reports/2026-12-18T12-20-35-295Z-cycle--2026-12-18T12-20.md) | 5 | 0 | — | #1, #2 |

The 12:20Z cycle ran three minutes before the watch began and is not counted in the 13.

## Honest notes

- All four fixes are logged as `fixer:*:tirion-incomplete-but-verified`. They were accepted because the diff was bounded and the tests and Sonar gate passed, not because of Tirion's self-report.
- The scout baseline gate on main was `ERROR` throughout the run. Main reached `OK` after post-run fixes by another AI (Muse), recorded in [BUILD_LOG.md](../BUILD_LOG.md).
- In watch mode the Omega wording agent is not invoked. See the README section [What went wrong, said plainly](../README.md#what-went-wrong-said-plainly).
- The `reportPath` values inside run logs are absolute paths on the build machine. The same reports are committed under [reports/](../reports/).
