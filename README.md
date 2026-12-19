# Omega SonarQube Night Crew

A restartable Node.js night crew for a repository analyzed by SonarQube Cloud. It polls every 30 minutes by default, ranks real SonarQube findings deterministically, checks README claims against the target repository, and delegates narrow repairs to the local Tirion CLI. It opens or reuses a pull request for each fix and **never merges** it.

## Judge path — where each criterion is proven

**The chore:** a tech-debt night crew. Omega agents read SonarQube Cloud's own
open issues, hand only safe fixes to Tirion headless, open a PR per fix, and
nothing merges until the SonarQube PR quality gate passes. Security findings
are report-only overnight — never auto-fixed.

| Criterion | Evidence |
|---|---|
| Tirion + SonarQube (25) | Tirion is the only code-writing worker at runtime (Fixer invokes `tirion --prompt` headless per issue); sessions/prompts in [BUILD_LOG.md](BUILD_LOG.md). Four unattended PRs merged: [#1](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/1), [#2](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/2), [#3](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/3), [#4](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/4) — each Sonar PR gate OK, 0 new issues. Main gate OK, 0 open issues: https://sonarcloud.io/project/overview?id=amanrane28coder_sonar-gatekeeper-night-crew |
| Omega (25) | Scout / Fixer / Verifier-Babysitter roles with checkpointed state, stable issue-derived branches + action IDs, resume without duplicate PRs. 6h05m unattended run, 13 cycles, 5:53–11:58 PM IST Dec 18: timestamped logs in [`runs/`](runs/). |
| Tools together (20) | Official best pattern: Omega agents hand every code change to Tirion; nothing merges until SonarQube passes it. Verifier polls the Sonar PR gate by PR number and reports honestly: "ready for a human to merge; issue closes on merge." |
| Real team would leave it running (20) | Safe-issue filter (effort ≤30 min, safe rule classes only, tests required for regex simplification), security/vulnerability findings report-only, every skip logged with a reason, max 2 fixes/cycle, never auto-merges, PR babysitter re-verifies open PRs each cycle. |
| Demo / morning report | Honest morning report (failures included, max 3 human actions): [`reports/morning-report.md`](reports/morning-report.md) · [`reports/morning-report.html`](reports/morning-report.html). Pull-the-plug proof, no network/token needed: `npm run demo:plug-test` → PASS (resumed, no repeated work, no duplicate PR). Tests: `npm test` (15/15). |

**What went wrong, said plainly:** first cycles failed (Tirion "incomplete",
zero PRs — root cause: target clone missing `node_modules`); the laptop slept
at 2:48 PM and that segment was discarded, not padded; a queue bug starved new
issues and was fixed with a regression test. Full record in the morning report.

## Requirements and setup

- Node.js 22.18+ (Omega's published runtime and its stores require this range).
- Git available and authenticated for the target repository's origin.
- A target repo connected to SonarQube Cloud, the Tirion CLI on PATH. Public SonarQube Cloud projects work without a token; private projects require a token with project read access.

```sh
npm install
cp .env.example .env
# Edit .env: set TARGET_REPO and SONAR_PROJECT_KEY; set SONAR_TOKEN only for private projects.
# Optional second backlog: TARGET_REPO_2 and SONAR_PROJECT_KEY_2 (same SONAR_TOKEN).
npm test
npm run start
# Scout only; no state, report, or repository changes:
npm run dry-run
# Long-running unattended cycles (Ctrl-C to stop):
npm run watch
```

Do not commit `.env` or generated `state/`. Timestamped `runs/` logs and `reports/` (Markdown and HTML) are intentionally committable; review them for sensitive repository details before sharing. Keep credentials in a secret manager for a service deployment. Provide a clean working tree on `TARGET_BASE_BRANCH` (default `main`) with an `origin` remote. The crew refuses switching away from uncommitted changes. It creates `night-shift/<issue-key>` branches, commits only issue-specific edits, pushes them and opens (or reuses) one PR to `main`.

## Team design and evidence boundary

- **Scout** fetches `/api/issues/search` for OPEN/CONFIRMED/REOPENED issues and `/api/qualitygates/project_status`. It queues only issues with a Sonar effort estimate of 30 minutes or less and a safe rule class (unused imports/variables, dead code, naming, duplicated literals, missing type hints, or simple complexity smells). The JavaScript `S8786` regex-simplification rule is additionally eligible only when the target repository has tests: the simplification is intended to preserve behavior, is verified by those tests, and must still pass the Sonar PR gate. `javascript:S2189` loop-invariant bugs are deliberately excluded from safe classes because they require a behavior fix; they remain report-only for crew triage. Security hotspots, vulnerabilities, over-effort, and unclassified rules are report-only/skipped with a logged reason. Safe issues rank gate-blocking first, then effort ascending; at most two are fixed per cycle.
- Scout also checks target `README.md` `npm run`, `pnpm`, and `yarn` script claims against `package.json.scripts` and recognized documented source/config file paths against disk. These checks are deterministic and report their evidence.
- **Fixer** invokes Tirion with `--mode build --access workspace --allow-network=github.com,api.github.com,sonarcloud.io --timeout 1800 --format result-json --session-id night-shift-<issue-key> --resume-existing --prompt <task>`, without shell interpolation. It logs `outcome.status` and exit code, and treats anything other than success/zero as failure. The task carries exact issue details. It pushes `night-shift/<issue-key>` and uses `gh` to reuse an open PR or create one; it never merges.
- **Verifier/Reporter** runs tests and polls SonarQube's gate and issues APIs for the PR number. Tests pass, PR gate `OK`, and zero new issues means ready for a human to merge; the target issue closes on merge, not before. A post-merge check on main confirms and reports when it actually closes. It never merges.

Dry-run performs Scout only and prints the ranked safe queue and skip reasons without writing crew state or changing the target repository. The Omega app registers Scout, Fixer, and Verifier/Reporter roles alongside triage-wording and report-drafting agents. Scout/Fixer/Verifier behavior is controlled by deterministic application code and the Tirion subprocess, not model decisions. Omega wording is pinned to the keyless `echo` model so unattended runs cannot accidentally make external strong-model calls. Strong-model coding work is delegated only through Tirion. Tests exercise parsing against recorded fixtures and do not call a model or live Sonar.

## Durable runs and idempotency

`state/crew.json` stores each cycle's phase and issue results plus already-verified issue IDs using atomic temp-file replacement. The cycle checkpoint is saved after each agent/issue step; `runs/<cycle>.jsonl` records timestamped transitions and action IDs. Completed issues in a resumed cycle are skipped. The issue-derived branch and stable action ID make pushes repeatable; existing work and an existing open PR are reused on resume, preventing duplicate PR creation. Reports are written under `reports/`.

`npm run watch` waits 30 minutes between cycles by default. Override with `CYCLE_INTERVAL_MS` (minimum 60 seconds). A stable cycle ID is based on the UTC minute, so a process restart within that minute resumes the unfinished cycle. After six hours, the process continues to poll; operational deployments should still supervise/restart the process and preserve its `CREW_HOME` directory.

## Configuration

See `.env.example`. Before the first test or Tirion fix in each cycle, the crew checks the target dependencies. If `node_modules` is missing, it runs `npm ci --ignore-scripts` when a lockfile exists, otherwise `npm install --ignore-scripts` when `package.json` exists. Setup runs once per cycle and is recorded as `setup:deps`; install scripts are never run. `SETUP_COMMAND` optionally overrides this automatic setup with one command or commands separated by `&&`; npm `ci`/`install` commands are forced to include `--ignore-scripts`. `TEST_COMMAND` may contain one command or multiple commands separated by `&&`; each is launched without a shell, and only a successful exit counts. Set it to your actual test suite (for example `npm test`). Avoid shell metacharacters and wrapper commands. SonarQube Cloud PR analysis must be available through the API; Verifier treats HTTP 404 and gate status NONE as not-ready, polling with backoff for up to 15 minutes before failing. The babysitter re-verifies every open Night Shift PR each cycle and updates its verdict from the current gate and issue results.

## Judge reproduction and tool disclosure

Run `npm run demo:plug-test` for a local-only checkpoint/restart demonstration. It simulates interruption after durable completion, resumes, and asserts one work execution and one modeled open PR; it does not contact GitHub, SonarQube, or create a real PR. `npm test` runs the suite. No SONAR_TOKEN is needed for either command.

Tirion is the main build tool and the only strong-model code worker at runtime; see [BUILD_LOG.md](BUILD_LOG.md) for the session/prompt record. Other AI tool used: Muse (Meta's personal AI assistant) for orchestration, research, packaging, and — on Dec 18 night after Tirion's model quota was exhausted — direct fixes to the remaining main-gate issues, disclosed in BUILD_LOG.md. Runtime findings and verdicts are deterministic (SonarQube API, tests, gate polls), never model guesses.

## Scope / operational caveats

- This is a generic crew; it cannot be connected to a target project until `.env` is configured.
- SonarCloud reports PR analysis after automatic analysis completes; the verifier polls for a gate response for up to 15 minutes. Configure automatic analysis for the target repository.
- A killed Tirion process is checkpointed as in-progress. On restart, an existing issue-specific change is reused; if no changes were written, the task can be retried. External VCS updates use stable branches and repeatable pushes; no side-effect can guarantee exactly-once behavior across arbitrary remote outages, so logs record each attempt.
- The crew does not claim overall gate success from a Scout baseline gate. Only a verifier pass for the relevant branch is a fix acceptance.
