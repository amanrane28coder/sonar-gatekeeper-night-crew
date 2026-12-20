import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, runOmegaWording } from "../src/crew.js";

test("OMEGA_MODEL env selects local Ollama, default echo", () => {
  const base = { TARGET_REPO: "/tmp/x", SONAR_PROJECT_KEY: "k" };
  assert.equal(loadConfig(base).model, "echo");
  assert.equal(loadConfig({ ...base, OMEGA_MODEL: "ollama:qwen2.5-coder:7b" }).model, "ollama:qwen2.5-coder:7b");
});

test("Ollama failure falls back to echo and logs wording", async () => {
  const root = mkdtempSync(join(tmpdir(), "omega-ollama-"));
  mkdirSync(join(root, "runs")); const cycle = { id: "cycle-proof", snapshot: { gate: { status: "OK" }, issues: [], skipped: [] }, failures: [], results: {} };
  await runOmegaWording({ model: "ollama:missing-model-xyz" }, root, cycle);
  assert.equal(cycle.omegaWording.provider, "echo-fallback");
  const log = readdirSync(join(root, "runs")).map((f) => readFileSync(join(root, "runs", f), "utf8")).join("");
  assert.match(log, /omega:report-drafting/);
});
