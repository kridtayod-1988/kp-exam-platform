import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(new URL("../../..", import.meta.url).pathname);
const outputs = [
  resolve(root, "public"),
  resolve(root, "workers/api/public")
];
const requiredFiles = [
  "index.html",
  "admin-ai-simulation.html",
  "_headers",
  "assets/styles.css",
  "js/app.js",
  "js/auth-ui.js",
  "js/config.js",
  "js/exam-engine.js",
  "js/ai-simulation.js",
  "js/admin-ai-simulation.js"
];

test("Staging build creates every required asset in both Worker output directories", () => {
  for (const output of outputs) {
    for (const relativePath of requiredFiles) {
      const file = resolve(output, relativePath);
      assert.equal(existsSync(file), true, `Missing Staging asset: ${file}`);
      assert.equal(statSync(file).isFile(), true, `Not a file: ${file}`);
      assert.ok(statSync(file).size > 0, `Empty Staging asset: ${file}`);
    }
  }
});

test("Frontend and API Worker receive identical copies of each Staging asset", () => {
  for (const relativePath of requiredFiles) {
    const frontend = readFileSync(resolve(outputs[0], relativePath));
    const api = readFileSync(resolve(outputs[1], relativePath));
    assert.deepEqual(api, frontend, `Staging asset differs between Workers: ${relativePath}`);
  }
});
