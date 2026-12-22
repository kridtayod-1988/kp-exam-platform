import test from "node:test";
import assert from "node:assert/strict";
import { handleStats } from "../src/stats.js";

const ORIGIN = "https://frontend.example";
const SESSION_TOKEN = "opaque-session-token";
const CSRF_TOKEN = "session-csrf-token";

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function makeDb({ role = "user", summary = null, perMode = [], perGroup = [], weakest = [], trend = [], profile = null } = {}) {
  const state = { role, summary, perMode, perGroup, weakest, trend, profile };
  const sessionRow = {
    profile_id: "profile-1",
    csrf_token_hash: null,
    expires_at: "2099-01-01 00:00:00",
    email: "user@example.test",
    display_name: "Test User",
    picture_url: null,
    role,
    is_active: 1
  };
  const db = {
    state,
    async init() {
      sessionRow.csrf_token_hash = await sha256(CSRF_TOKEN);
    },
    prepare(sql) {
      let values = [];
      const statement = {
        sql,
        bind(...args) { values = args; statement.values = args; return statement; },
        async first() {
          if (sql.includes("FROM auth_sessions s JOIN profiles")) return sessionRow;
          if (sql.includes("total_attempts")) return state.summary;
          if (sql.includes("FROM profiles WHERE id = ?")) return state.profile;
          return null;
        },
        async all() {
          if (sql.includes("GROUP BY a.mode")) return { results: state.perMode };
          if (sql.includes("sg.id, sg.name")) return { results: state.perGroup };
          if (sql.includes("sc.id, sc.name")) return { results: state.weakest };
          if (sql.includes("a.submitted_at DESC")) return { results: state.trend };
          return { results: [] };
        },
        async run() { return { success: true, meta: { changes: 1 } }; }
      };
      return statement;
    },
    async batch(statements) { return statements.map(() => ({ meta: { changes: 1 } })); }
  };
  return db;
}

function makeRequest() {
  return new Request("https://api.example.test/api/stats", {
    headers: {
      Origin: ORIGIN,
      Cookie: `__Host-kp_session=${SESSION_TOKEN}; __Host-kp_csrf=${CSRF_TOKEN}`
    }
  });
}

async function makeEnv(DB, extra = {}) {
  await DB.init();
  return {
    DB,
    APP_ENV: "preview",
    AUTH_ENABLED: "true",
    CORS_ALLOWED_ORIGINS: ORIGIN,
    ...extra
  };
}

test("stats require a signed-in session", async () => {
  const DB = makeDb();
  const env = await makeEnv(DB);
  const anonymous = new Request("https://api.example.test/api/stats", { headers: { Origin: ORIGIN } });
  const response = await handleStats(anonymous, env, new URL(anonymous.url));
  assert.equal(response.status, 401);
});

test("stats endpoint is disabled without auth", async () => {
  const DB = makeDb();
  const env = await makeEnv(DB, { AUTH_ENABLED: "false" });
  const response = await handleStats(makeRequest(), env, new URL("https://api.example.test/api/stats"));
  assert.equal(response.status, 404);
});

test("stats aggregate summary, per-mode, per-group, and trend data", async () => {
  const DB = makeDb({
    summary: {
      total_attempts: 12,
      completed_count: 8,
      average_percentage: 68.5,
      best_percentage: 92,
      practice_seconds: 5400,
      total_correct: 96
    },
    perMode: [{ mode: "practice", completed_count: 5, average_percentage: 70 }],
    perGroup: [{
      group_id: "verbal", group_name: "ภาษาไทย", answered_count: 40,
      correct_count: 30, percentage: 75
    }],
    weakest: [{
      subject_id: "th-1", subject_name: "วิเคราะห์ 50", answered_count: 10,
      correct_count: 4, percentage: 40
    }],
    trend: [{
      attempt_id: "a-1", mode: "practice", score: 7, question_count: 10,
      percentage: 70, exam_year_label: "พ.ศ. 2567", submitted_at: "2026-11-30T10:00:00.000Z"
    }],
    profile: { xp: 960, level: 4, plan: "premium", premium_until: "2099-01-01T00:00:00.000Z" }
  });
  const env = await makeEnv(DB);
  const response = await handleStats(makeRequest(), env, new URL("https://api.example.test/api/stats"));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.data.summary.total_attempts, 12);
  assert.equal(payload.data.summary.average_percentage, 68.5);
  assert.equal(payload.data.summary.practice_seconds, 5400);
  assert.equal(payload.data.per_mode[0].mode, "practice");
  assert.equal(payload.data.per_group[0].percentage, 75);
  assert.equal(payload.data.weakest_subjects[0].percentage, 40);
  assert.equal(payload.data.trend[0].percentage, 70);
  assert.equal(payload.data.profile.xp, 960);
  assert.equal(payload.data.profile.is_premium, true);
});

test("stats compute weakest subjects only after an answer threshold", async () => {
  const DB = makeDb({ weakest: [] });
  const env = await makeEnv(DB);
  const response = await handleStats(makeRequest(), env, new URL("https://api.example.test/api/stats"));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(payload.data.weakest_subjects, []);
});
