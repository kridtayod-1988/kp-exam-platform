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

function makeEndToEndDb() {
  const profileId = "profile-e2e";
  const csrfHashPromise = digest(CSRF);
  const sections = [
    { section_code: "part-1", section_title: "คณิตศาสตร์และภาษาไทย", section_order: 1, section_question_count: 50, pass_percent: 60, topic_id: "topic-1", topic_title: "คณิตศาสตร์", topic_order: 1, target_count: 50 },
    { section_code: "part-2", section_title: "ภาษาอังกฤษ", section_order: 2, section_question_count: 25, pass_percent: 50, topic_id: "topic-2", topic_title: "ภาษาอังกฤษ", topic_order: 1, target_count: 25 },
    { section_code: "part-3", section_title: "กฎหมาย", section_order: 3, section_question_count: 25, pass_percent: 60, topic_id: "topic-3", topic_title: "กฎหมาย", topic_order: 1, target_count: 25 }
  ];
  const bank = sections.flatMap((section, si) => Array.from({ length: si === 0 ? 5 : si === 1 ? 3 : 2 }, (_, i) => ({
    id: si * 10 + i + 1,
    question_text: `Bank question ${si + 1}-${i + 1}`,
    passage: null,
    choices: '["A","B","C","D"]',
    correct_index: 1,
    explanation: `Bank explanation ${si + 1}-${i + 1}`,
    difficulty: "medium",
    subcategory_id: null,
    source_question_ref: `E2E-${si + 1}-${i + 1}`,
    topic_id: section.topic_id,
    topic_title: section.topic_title,
    topic_order: section.topic_order,
    section_code: section.section_code,
    section_title: section.section_title,
    section_order: section.section_order,
    pass_percent: section.pass_percent
  })));
  bank.push({
    id: 999, question_text: "RESERVED QUESTION MUST NOT BE SELECTED", passage: null,
    choices: '["A","B","C","D"]', correct_index: 1, explanation: "Reserved item",
    difficulty: "medium", subcategory_id: null, source_question_ref: "E2E-RESERVE",
    topic_id: "topic-1", topic_title: "คณิตศาสตร์", topic_order: 1,
    section_code: "part-1", section_title: "คณิตศาสตร์และภาษาไทย",
    section_order: 1, pass_percent: 60, selection_status: "reserve",
    quality_status: "ready", is_active: 1
  });
  for (const row of bank) {
    if (!row.selection_status) row.selection_status = "available";
    if (!row.quality_status) row.quality_status = "ready";
    if (row.is_active == null) row.is_active = 1;
  }
  let attempt = null;
  let items = [];
  const answers = new Map();
  let nextItemId = 1;
  const DB = {
    async init() {},
    prepare(sql) {
      const stmt = {
        sql, args: [],
        bind(...args) { this.args = args; return this; },
        async first() {
          if (sql.includes("FROM auth_sessions s JOIN profiles")) {
            return { profile_id: profileId, csrf_token_hash: await csrfHashPromise, expires_at: "2099-01-01 00:00:00", email: "user@example.test", display_name: "E2E", picture_url: null, role: "user", is_active: 1 };
          }
          if (sql.includes("FROM practice_exam_sets ps") && sql.includes("b.status = 'active'")) {
            return { id: "practice-set", blueprint_id: "blueprint-e2e", time_limit_seconds: 600, blueprint_title: "Blueprint E2E", total_questions: 100, duration_seconds: 10800, version: 4 };
          }
          if (sql.includes("FROM practice_attempts WHERE id = ? AND user_id = ?")) {
            return attempt && attempt.id === stmt.args[0] && attempt.user_id === stmt.args[1] ? { ...attempt } : null;
          }
          if (sql.includes("UPDATE practice_attempts")) {
            const [score, sectionJson, passed, submittedAt, id, userId] = stmt.args;
            if (!attempt || attempt.id !== id || attempt.user_id !== userId || attempt.status !== "in_progress") return null;
            Object.assign(attempt, { status: "submitted", score, section_scores_json: sectionJson, passed, submitted_at: submittedAt });
            return { id };
          }
          return null;
        },
        async all() {
          if (sql.includes("FROM exam_blueprint_sections s") && sql.includes("JOIN exam_blueprint_topics t")) {
            return { results: sections.map(x => ({ ...x })) };
          }
          if (sql.includes("FROM practice_questions pq") && sql.includes("m.status = 'approved'")) {
            assert.match(sql, /pq\.selection_status = 'available'/);
            assert.match(sql, /pq\.quality_status IN \('ready','corrected'\)/);
            return { results: bank.filter(x => x.selection_status === "available" && ["ready","corrected"].includes(x.quality_status) && x.is_active === 1).map(x => ({ ...x })) };
          }
          if (sql.includes("FROM practice_attempt_items") && sql.includes("ORDER BY")) {
            if (sql.includes("correct_index_snapshot")) {
              return { results: items.map(item => ({ ...item, selected_index: answers.get(item.id) ?? null })) };
            }
            return { results: items.map(({ id, position, section_code, section_title_snapshot, topic_id, topic_title_snapshot, question_text_snapshot, passage_content_snapshot, choices_snapshot, difficulty_snapshot }) => ({ id, position, section_code, section_title_snapshot, topic_id, topic_title_snapshot, question_text_snapshot, passage_content_snapshot, choices_snapshot, difficulty_snapshot })) };
          }
          if (sql.includes("json_array_length(choices_snapshot)")) {
            const ids = stmt.args.slice(1);
            return { results: items.filter(item => ids.includes(item.id)).map(item => ({ id: item.id, choice_count: 4 })) };
          }
          return { results: [] };
        }
      };
      return stmt;
    },
    async batch(statements) {
      for (const stmt of statements) {
        const a = stmt.args;
        if (stmt.sql.includes("INSERT INTO practice_attempts")) {
          attempt = {
            id: a[0], user_id: a[1], practice_exam_set_id: a[2], blueprint_id: a[3],
            blueprint_version: a[4], blueprint_snapshot_json: a[5], question_count: a[6],
            mode: a[7], status: "in_progress", started_at: "2026-12-25T00:00:00.000Z",
            submitted_at: null, time_limit_seconds: a[8], score: null, section_scores_json: null, passed: null
          };
        } else if (stmt.sql.includes("INSERT INTO practice_attempt_items")) {
          items.push({
            id: nextItemId++, attempt_id: a[0], source_type: "practice", practice_question_id: a[1],
            position: a[2], section_code: a[3], section_title_snapshot: a[4], section_sort_order: a[5],
            topic_id: a[6], topic_title_snapshot: a[7], topic_sort_order: a[8], topic_position: a[9],
            question_text_snapshot: a[10], passage_content_snapshot: a[11], choices_snapshot: a[12],
            correct_index_snapshot: a[13], explanation_snapshot: a[14], difficulty_snapshot: a[15],
            subcategory_id_snapshot: a[16], subject_name_snapshot: a[17], source_ref_snapshot: a[18]
          });
        } else if (stmt.sql.includes("INSERT INTO practice_attempt_answers")) {
          answers.set(a[0], a[1]);
        }
      }
      return [];
    }
  };
  return { DB, bank, get attempt() { return attempt; }, get items() { return items; }, answers };
}

function e2eRequest(path, { method = "GET", body } = {}) {
  return new Request("https://api.example.test" + path, {
    method,
    headers: {
      Origin: ORIGIN,
      Cookie: `__Host-kp_session=session-token; __Host-kp_csrf=${CSRF}`,
      "X-CSRF-Token": CSRF,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}

test("end-to-end practice attempt snapshots questions, hides answers, saves answers and submits section scores", async () => {
  const state = makeEndToEndDb();
  const env = await envFor(state.DB);
  const startReq = e2eRequest("/api/practice/attempts", {
    method: "POST",
    body: { practice_exam_set_id: "practice-set", question_count: 10, mode: "practice" }
  });
  const startResponse = await handlePracticeEngine(startReq, env, new URL(startReq.url));
  assert.equal(startResponse.status, 201);
  const started = await startResponse.json();
  const attemptId = started.data.attempt.id;
  assert.equal(started.data.questions.length, 10);
  assert.equal(state.items.some(item => item.practice_question_id === 999), false);
  assert.deepEqual(started.data.questions.map(q => q.section_code), [
    "part-1","part-1","part-1","part-1","part-1",
    "part-2","part-2","part-2",
    "part-3","part-3"
  ]);
  assert.equal(started.data.questions.some(q => "correct_index" in q || "explanation" in q), false);

  // Edit the source bank after attempt creation; the stored attempt snapshot must remain unchanged.
  state.bank[0].question_text = "Edited source bank question";
  state.bank[0].choices = '["Edited A","Edited B","Edited C","Edited D"]';
  state.bank[0].correct_index = 3;
  state.bank[0].explanation = "Edited source bank explanation";
  const readReq = e2eRequest(`/api/practice/attempts/${attemptId}`);
  const readResponse = await handlePracticeEngine(readReq, env, new URL(readReq.url));
  const readBody = await readResponse.json();
  assert.equal(readBody.data.questions[0].question_text, "Bank question 1-1");
  assert.deepEqual(readBody.data.questions[0].choices, ["A","B","C","D"]);
  assert.equal(readBody.data.questions.some(q => "correct_index" in q || "explanation" in q), false);

  const answerRows = state.items.map((item, index) => ({
    attempt_item_id: item.id,
    selected_index: item.section_code === "part-3" && index === 9 ? 0 : 1
  }));
  const answerReq = e2eRequest(`/api/practice/attempts/${attemptId}/answers`, {
    method: "POST", body: { answers: answerRows }
  });
  const answerResponse = await handlePracticeEngine(answerReq, env, new URL(answerReq.url));
  assert.equal(answerResponse.status, 200);
  assert.equal((await answerResponse.json()).data.saved_count, 10);

  const submitReq = e2eRequest(`/api/practice/attempts/${attemptId}/submit`, { method: "POST", body: {} });
  const submitResponse = await handlePracticeEngine(submitReq, env, new URL(submitReq.url));
  assert.equal(submitResponse.status, 200);
  const submitted = (await submitResponse.json()).data.result;
  assert.equal(submitted.status, "submitted");
  assert.equal(submitted.score, 9);
  assert.equal(submitted.total, 10);
  assert.equal(submitted.passed, false);
  assert.deepEqual(submitted.section_scores.map(s => [s.section_code, s.correct, s.total, s.passed]), [
    ["part-1", 5, 5, true],
    ["part-2", 3, 3, true],
    ["part-3", 1, 2, false]
  ]);
  assert.equal(submitted.questions[0].correct_index, 1);
  assert.equal(submitted.questions[0].explanation, "Bank explanation 1-1");

  const resultReq = e2eRequest(`/api/practice/attempts/${attemptId}/result`);
  const resultResponse = await handlePracticeEngine(resultReq, env, new URL(resultReq.url));
  assert.equal(resultResponse.status, 200);
  assert.equal((await resultResponse.json()).data.result.score, 9);
});
