# Omega local Ollama proof (Dec 20, 2026)

Post-qualifying-run and post-demo-v7 wiring. The 6h05m qualifying run used echo wording; this proof does not rewrite that history.

- Provider: ollama (local, zero API credits)
- Model: ollama:qwen2.5-coder:7b (already installed on the Mac, 4.7 GB)
- Setup: ollama serve, ollama pull qwen2.5-coder:7b, OMEGA_MODEL=ollama:qwen2.5-coder:7b
- Safety: Ollama writes triage/report wording only. Safe-issue filter, Sonar gate verdicts and never-merge stay deterministic code. If Ollama is down, wording falls back to echo and the cycle continues.
- Judge evidence: runs/cycle-ollama-proof.jsonl contains omega:model:ollama with provider, model, timestamp and generated wording.
