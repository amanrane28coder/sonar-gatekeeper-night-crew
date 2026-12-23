# Real integration proof — no token needed

This page separates the live sponsor-product evidence from the offline restart test. Public SonarQube Cloud and GitHub links below need no token.

## Real: SonarQube Cloud + GitHub + Tirion crew PRs

- Sonar project (main gate Passed/OK, 0 open issues at final check): https://sonarcloud.io/project/overview?id=amanrane28coder_sonar-gatekeeper-night-crew
- Public gate API: https://sonarcloud.io/api/qualitygates/project_status?projectKey=amanrane28coder_sonar-gatekeeper-night-crew
- Public open-issues API: https://sonarcloud.io/api/issues/search?componentKeys=amanrane28coder_sonar-gatekeeper-night-crew&resolved=false
- Crew-opened PRs, all merged by a human: [#1](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/1), [#2](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/2), [#3](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/3), [#4](https://github.com/amanrane28coder/sonar-gatekeeper-night-crew/pull/4)
- Qualifying run: 6h05m, 13 cycles, Dec 18 17:53–23:58 IST. First log [runs/cycle--2026-12-18T12-23.jsonl](../runs/cycle--2026-12-18T12-23.jsonl), last log [runs/cycle--2026-12-18T18-28.jsonl](../runs/cycle--2026-12-18T18-28.jsonl), full table in [evidence.md](evidence.md).
- In those logs, Verifier/Babysitter entries record Sonar PR gate `OK` with zero new issues before any PR is called ready. The crew never merges; a human merged #1–#4 at 23:58–23:59 IST.
- Tirion was the runtime code writer, one headless task per Sonar issue on `night-shift/<issue-key>` branches. All four fixes are honestly logged `tirion-incomplete-but-verified`: accepted only because the diff was bounded and tests + Sonar PR gate passed independently.

## Real, but post-qualifying (disclosed)

Omega workflow-runner, durable handoffs and local Ollama wording were wired Dec 20, after the Dec 18 qualifying run. They are current code with proof in [omega-evidence.md](omega-evidence.md), not retroactively claimed as part of the 6h05m run.

## Offline plug-test: what is fake, on purpose

`npm run demo:plug-test` runs the real `runCycle` restart logic against a fake Sonar HTTP server, fake Tirion and fake `gh` registry. It SIGKILLs mid-Fixer, restarts, and counts 1 Tirion execution + 1 PR registry entry to prove no repeated work / no duplicate PR without needing tokens, quota or a live backlog.

That test proves checkpoint/resume behavior only. It does **not** prove live Sonar, Tirion or GitHub integration — the PRs, Sonar project and run logs above do that.
