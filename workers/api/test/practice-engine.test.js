import test from "node:test";
import assert from "node:assert/strict";
import { handlePracticeEngine, calculatePracticeScore } from "../src/practice-engine.js";

const ORIGIN = "https://frontend.example";
const CSRF = "practice-csrf-token";

async function digest(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function makeDb({ authenticated = true, set = null } = {}) {
  const calls = [];
  const db = {
    calls,
    async init() { this.csrfHash = await digest(CSRF); },
    prepare(sql) {
      calls.push(sql);
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes("FROM auth_sessions s JOIN profiles")) {
            return authenticated ? {
              profile_id: "profile-1", csrf_token_hash: db.csrfHash,
              expires_at: "2099-01-01 00:00:00", email: "user@example.test",
              display_name: "Test", picture_url: null, role: "user", is_active: 1
            } : null;
          }
          if (sql.includes("FROM practice_exam_sets ps") && sql.includes("b.status = 'active'")) return set;
          return null;
        },
        async all() { return { results: [] }; },
        async run() { return { success: true, meta: { changes: 1 } }; }
      };
    },
    async batch() { throw new Error("Unexpected write in this test"); }
  };
  return db;
}

function request(path, { method = "GET", body, withSession = true } = {}) {
  return new Request("https://api.example.test" + path, {
    method,
    headers: {
      Origin: ORIGIN,
      ...(withSession ? { Cookie: `__Host-kp_session=session-token; __Host-kp_csrf=${CSRF}`, "X-CSRF-Token": CSRF } : {}),
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}

async function envFor(DB, enabled = "true") {
  await DB.init();
  return {
    DB, APP_ENV: "preview", AUTH_ENABLED: "true",
    PRACTICE_BANK_API_ENABLED: enabled,
    CORS_ALLOWED_ORIGINS: ORIGIN
  };
}

test("Practice Bank API stays disabled unless the Staging feature flag is enabled", async () => {
  const DB = makeDb();
  const env = await envFor(DB, "false");
  const req = request("/api/practice/sets");
  const response = await handlePracticeEngine(req, env, new URL(req.url));
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, "PRACTICE_BANK_API_NOT_ENABLED");
});

test("Practice Bank reads require an authenticated session", async () => {
  const DB = makeDb({ authenticated: false });
  const env = await envFor(DB);
  const req = request("/api/practice/sets", { withSession: false });
  const response = await handlePracticeEngine(req, env, new URL(req.url));
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, "UNAUTHENTICATED");
});

test("attempt creation requires CSRF and refuses a draft or inactive set", async () => {
  const DB = makeDb({ set: null });
  const env = await envFor(DB);
  const req = request("/api/practice/attempts", {
    method: "POST",
    body: { practice_exam_set_id: "kpor-practice-blueprint-100-v1", question_count: 100, mode: "full_simulation" }
  });
  const response = await handlePracticeEngine(req, env, new URL(req.url));
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, "PRACTICE_SET_NOT_FOUND");
  assert.equal(DB.calls.some(sql => sql.includes("INSERT INTO practice_attempts")), false);
});

test("attempt creation rejects invalid question counts before touching the bank", async () => {
  const DB = makeDb();
  const env = await envFor(DB);
  const req = request("/api/practice/attempts", {
    method: "POST",
    body: { practice_exam_set_id: "kpor-practice-blueprint-100-v1", question_count: 7 }
  });
  const response = await handlePracticeEngine(req, env, new URL(req.url));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, "INVALID_QUESTION_COUNT");
  assert.equal(DB.calls.some(sql => sql.includes("FROM practice_exam_sets")), false);
});

test("the selector explicitly requires approved, ready, active, available questions", async () => {
  const source = await import("node:fs/promises");
  const code = await source.readFile(new URL("../src/practice-engine.js", import.meta.url), "utf8");
  assert.match(code, /m\.status = 'approved'/);
  assert.match(code, /pq\.quality_status IN \('ready','corrected'\)/);
  assert.match(code, /pq\.selection_status = 'available'/);
  assert.match(code, /pq\.is_active = 1/);
  assert.match(code, /correct_index_snapshot/);
  assert.match(code, /explanation_snapshot/);
});

const blueprintSnapshotForScoring = {
  id: "blueprint-test",
  version: 1,
  sections: [
    { section_code: "part-1", title: "คณิตศาสตร์และภาษาไทย", pass_percent: 60 },
    { section_code: "part-2", title: "ภาษาอังกฤษ", pass_percent: 50 },
    { section_code: "part-3", title: "กฎหมาย", pass_percent: 60 }
  ]
};

test("scoring applies the three thresholds stored in the immutable Blueprint Snapshot", () => {
  const rows = [
    { section_code: "part-1", correct_index_snapshot: 1, selected_index: 1 },
    { section_code: "part-1", correct_index_snapshot: 1, selected_index: 1 },
    { section_code: "part-1", correct_index_snapshot: 2, selected_index: 2 },
    { section_code: "part-1", correct_index_snapshot: 0, selected_index: 3 },
    { section_code: "part-1", correct_index_snapshot: 0, selected_index: null },
    { section_code: "part-2", correct_index_snapshot: 2, selected_index: 2 },
    { section_code: "part-2", correct_index_snapshot: 0, selected_index: null },
    { section_code: "part-3", correct_index_snapshot: 3, selected_index: 3 },
    { section_code: "part-3", correct_index_snapshot: 1, selected_index: 0 }
  ];
  const result = calculatePracticeScore(blueprintSnapshotForScoring, rows);
  assert.equal(result.score, 5);
  assert.equal(result.total, 9);
  assert.deepEqual(result.section_scores.map(s => [s.section_code, s.correct, s.total, s.pass_percent, s.passed]), [
    ["part-1", 3, 5, 60, true],
    ["part-2", 1, 2, 50, true],
    ["part-3", 1, 2, 60, false]
  ]);
  assert.equal(result.passed, false);
});

test("every Blueprint section must pass; an omitted section cannot be silently ignored", () => {
  const result = calculatePracticeScore(blueprintSnapshotForScoring, [
    { section_code: "part-1", correct_index_snapshot: 0, selected_index: 0 },
    { section_code: "part-2", correct_index_snapshot: 0, selected_index: 0 }
  ]);
  assert.equal(result.section_scores.length, 3);
  assert.equal(result.section_scores[2].total, 0);
  assert.equal(result.section_scores[2].passed, false);
  assert.equal(result.passed, false);
});

test("scoring uses the attempt snapshot even if live Blueprint thresholds later change", () => {
  const snapshot = structuredClone(blueprintSnapshotForScoring);
  const original = JSON.stringify(snapshot);
  const rows = [
    { section_code: "part-1", correct_index_snapshot: 0, selected_index: 0 },
    { section_code: "part-2", correct_index_snapshot: 0, selected_index: 0 },
    { section_code: "part-3", correct_index_snapshot: 0, selected_index: 0 }
  ];
  const result = calculatePracticeScore(snapshot, rows);
  assert.equal(result.passed, true);
  assert.equal(JSON.stringify(snapshot), original);
});

test("a question section absent from the Blueprint Snapshot is rejected", () => {
  assert.throws(() => calculatePracticeScore(blueprintSnapshotForScoring, [
    { section_code: "unexpected-section", correct_index_snapshot: 0, selected_index: 0 }
  ]), /ATTEMPT_SECTION_NOT_IN_SNAPSHOT/);
});
