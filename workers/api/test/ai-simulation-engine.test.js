import test from "node:test";
import assert from "node:assert/strict";
import { handleAiSimulationEngine } from "../src/ai-simulation-engine.js";

const SESSION = "test-session-token";
const CSRF = "test-csrf-token";
const ORIGIN = "https://frontend.example";

async function hash(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function makeDb() {
  const groups = {
    verbal: 1000,
    numerical: 2000,
    english: 3000,
    "civil-service": 4000
  };
  const state = { attempt: null, inserted: false };
  const session = {
    profile_id: "profile-1",
    csrf_token_hash: null,
    expires_at: "2099-01-01 00:00:00",
    email: "admin@example.test",
    display_name: "Test",
    picture_url: null,
    role: "user",
    is_active: 1
  };
  const DB = {
    state,
    async init() { session.csrf_token_hash = await hash(CSRF); },
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes("FROM auth_sessions s JOIN profiles")) return session;
          if (sql.includes("SELECT id FROM ai_simulation_attempts")) return null;
          if (sql.includes("SELECT * FROM ai_simulation_attempts")) return state.attempt;
          return null;
        },
        async all() {
          if (sql.includes("ORDER BY RANDOM()")) {
            const groupId = values[0];
            const start = groups[groupId];
            return { results: Array.from({ length: 25 }, (_, i) => ({ id: start + i + 1 })) };
          }
          if (sql.includes("FROM json_each(?) selected")) {
            const ids = JSON.parse(values[0]);
            return { results: ids.map((id, index) => ({
              id,
              question_text: "Generated question " + index,
              passage: null,
              choices: '["A","B","C","D"]',
              difficulty: "medium",
              correct_index: 2,
              explanation: "Private answer explanation",
              subject_group_id: Object.keys(groups).find(group => id > groups[group] && id <= groups[group] + 25),
              subject_group_name: "Group",
              subject_name: "Subcategory",
              selected_index: null,
              position: index
            })) };
          }
          return { results: [] };
        },
        async run() {
          if (sql.includes("INSERT INTO ai_simulation_attempts")) {
            state.inserted = true;
            state.attempt = {
              id: values[0], user_id: values[1], blueprint_json: values[2],
              question_ids_json: values[3], question_count: 100,
              duration_seconds: 10800, status: "in_progress",
              started_at: "2026-12-02 13:00:00",
              deadline_at: "2026-12-02 16:00:00",
              paused_at: null, remaining_seconds: null,
              submitted_at: null, score: null
            };
          }
          return { success: true, meta: { changes: 1 } };
        }
      };
    }
  };
  return DB;
}

function request(path, { method = "GET", body, csrf = true } = {}) {
  const headers = {
    Origin: ORIGIN,
    Cookie: `__Host-kp_session=${SESSION}; __Host-kp_csrf=${CSRF}`,
    ...(csrf ? { "X-CSRF-Token": CSRF } : {}),
    ...(body ? { "Content-Type": "application/json" } : {})
  };
  return new Request("https://api.example.test" + path, {
    method, headers, ...(body ? { body: JSON.stringify(body) } : {})
  });
}

test("AI simulation engine is disabled unless explicitly enabled", async () => {
  const response = await handleAiSimulationEngine(
    request("/api/ai-simulations", { method: "POST", body: {} }),
    { AUTH_ENABLED: "true", AI_SIMULATION_ENGINE_ENABLED: "false" },
    new URL("https://api.example.test/api/ai-simulations")
  );
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, "AI_SIMULATION_NOT_ENABLED");
});

test("starting AI simulation requires CSRF protection", async () => {
  const DB = makeDb();
  await DB.init();
  const env = { DB, AUTH_ENABLED: "true", AI_SIMULATION_ENGINE_ENABLED: "true", CORS_ALLOWED_ORIGINS: ORIGIN };
  const req = request("/api/ai-simulations", { method: "POST", body: {}, csrf: false });
  const response = await handleAiSimulationEngine(req, env, new URL(req.url));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "CSRF_INVALID");
});

test("AI simulation starts with 100 AI-only questions and never exposes answer keys", async () => {
  const DB = makeDb();
  await DB.init();
  const env = { DB, AUTH_ENABLED: "true", AI_SIMULATION_ENGINE_ENABLED: "true", CORS_ALLOWED_ORIGINS: ORIGIN };
  const req = request("/api/ai-simulations", { method: "POST", body: {} });
  const response = await handleAiSimulationEngine(req, env, new URL(req.url));
  const payload = await response.json();
  assert.equal(response.status, 201);
  assert.equal(DB.state.inserted, true);
  assert.equal(payload.data.attempt.question_count, 100);
  assert.equal(payload.data.attempt.duration_seconds, 10800);
  assert.equal(payload.data.questions.length, 100);
  assert.equal(new Set(payload.data.questions.map(q => q.id)).size, 100);
  assert.equal(payload.data.questions.filter(q => q.subject_group_id === "verbal").length, 25);
  assert.equal(payload.data.questions.filter(q => q.subject_group_id === "numerical").length, 25);
  assert.equal(payload.data.questions.filter(q => q.subject_group_id === "english").length, 25);
  assert.equal(payload.data.questions.filter(q => q.subject_group_id === "civil-service").length, 25);
  assert.equal(JSON.stringify(payload).includes("correct_index"), false);
  assert.equal(JSON.stringify(payload).includes("Private answer explanation"), false);
});
