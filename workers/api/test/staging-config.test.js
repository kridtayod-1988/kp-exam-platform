import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = JSON.parse(
  readFileSync(new URL("../wrangler.staging.jsonc", import.meta.url), "utf8")
);

test("Staging API targets the isolated Staging Worker", () => {
  assert.equal(config.name, "kp-exam-api-staging");
  assert.equal(config.vars?.APP_ENV, "preview");
  assert.equal(config.vars?.AUTH_ENABLED, "true");
});

test("Staging API binds only the approved Staging D1 database", () => {
  assert.deepEqual(config.d1_databases, [
    {
      binding: "DB",
      database_name: "kp_exam_platform_staging",
      database_id: "1c5fd65b-88d5-45da-90c0-543421f90576"
    }
  ]);
  assert.notEqual(
    config.d1_databases[0].database_id,
    "7e6e7817-48f7-4c14-ae45-cf7af6374aba",
    "Staging must never bind the Production D1 database"
  );
});

test("Staging API serves its bundled assets while routing API/Auth through the Worker", () => {
  assert.equal(config.assets?.directory, "./public");
  assert.equal(config.assets?.binding, "ASSETS");
  assert.ok(config.assets?.run_worker_first?.includes("/api/*"));
  assert.ok(config.assets?.run_worker_first?.includes("/auth/*"));
});


test("Staging API entrypoint is an ES Module Worker", () => {
  const packageJson = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8")
  );
  const workerSource = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");

  assert.equal(packageJson.type, "module");
  assert.equal(config.main, "./src/index.js");
  assert.match(workerSource, /export\\s+default\\s*\\{/);
  assert.doesNotMatch(workerSource, /addEventListener\\s*\\(\\s*["']fetch["']/);
});
