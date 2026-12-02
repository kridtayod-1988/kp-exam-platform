import test from "node:test";
import assert from "node:assert/strict";
import { handleAiSimulationAdmin } from "../src/ai-simulation-admin.js";

const SESSION = "admin-session-token";
const CSRF = "admin-csrf-token";
const ORIGIN = "https://frontend.example";

async function hash(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function makeDb(role = "admin") {
  const session = {
    profile_id: "profile-admin",
    csrf_token_hash: null,
    expires_at: "2099-01-01 00:00:00",
    email: "admin@example.test",
    display_name: "Admin",
    picture_url: null,
    role,
    is_active: 1
  };
  return {
    async init() { session.csrf_token_hash = await hash(CSRF); },
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes("FROM auth_sessions s JOIN profiles")) return session;
          if (sql.includes("FROM subject_groups WHERE id")) {
            return values[0] === "english"
              ? { id: "english", name: "ภาษาอังกฤษ", slug: "english" } : null;
          }
          return null;
        },
        async all() {
          if (sql.includes("FROM subject_groups")) {
            return { results: [{ id: "english", name: "ภาษาอังกฤษ", slug: "english" }] };
          }
          if (sql.includes("FROM subcategories")) {
            return { results: [{ id: "english-language", subject_group_id: "english", name: "ภาษาอังกฤษพื้นฐาน", slug: "english-language" }] };
          }
          return { results: [] };
        }
      };
    }
  };
}

function makeRequest(path, { method = "GET", body, csrf = true } = {}) {
  return new Request("https://api.example.test" + path, {
    method,
    headers: {
      Origin: ORIGIN,
      Cookie: `__Host-kp_session=${SESSION}; __Host-kp_csrf=${CSRF}`,
      ...(csrf ? { "X-CSRF-Token": CSRF } : {}),
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}

test("Admin AI generator is disabled unless explicitly enabled", async () => {
  const DB = makeDb();
  await DB.init();
  const req = makeRequest("/api/admin/ai-simulation/catalog");
  const response = await handleAiSimulationAdmin(req, { DB, AI_SIMULATION_ADMIN_ENABLED: "false" }, new URL(req.url));
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, "AI_SIMULATION_ADMIN_DISABLED");
});

test("AI generator denies non-admin users", async () => {
  const DB = makeDb("user");
  await DB.init();
  const req = makeRequest("/api/admin/ai-simulation/catalog");
  const response = await handleAiSimulationAdmin(req, {
    DB, AI_SIMULATION_ADMIN_ENABLED: "true", CORS_ALLOWED_ORIGINS: ORIGIN
  }, new URL(req.url));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "FORBIDDEN");
});

test("AI generation requires CSRF protection", async () => {
  const DB = makeDb();
  await DB.init();
  const req = makeRequest("/api/admin/ai-simulation/generate", {
    method: "POST",
    body: { subject_group_id: "english", count: 2 },
    csrf: false
  });
  const response = await handleAiSimulationAdmin(req, {
    DB, AI_SIMULATION_ADMIN_ENABLED: "true", CORS_ALLOWED_ORIGINS: ORIGIN
  }, new URL(req.url));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "CSRF_INVALID");
});

test("AI generation fails closed when the Worker Gemini secret is absent", async () => {
  const DB = makeDb();
  await DB.init();
  const req = makeRequest("/api/admin/ai-simulation/generate", {
    method: "POST",
    body: { subject_group_id: "english", subcategory_id: "english-language", count: 2 }
  });
  const response = await handleAiSimulationAdmin(req, {
    DB, AI_SIMULATION_ADMIN_ENABLED: "true", CORS_ALLOWED_ORIGINS: ORIGIN
  }, new URL(req.url));
  assert.equal(response.status, 503);
  const payload = await response.json();
  assert.equal(payload.error, "AI_PROVIDER_NOT_CONFIGURED");
  assert.equal(JSON.stringify(payload).includes("GEMINI_API_KEY"), false);
});
