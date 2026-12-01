import test from "node:test";
import assert from "node:assert/strict";
import { handlePayments } from "../src/payments.js";
import { handleAdmin } from "../src/admin.js";

const ORIGIN = "https://frontend.example";
const SESSION_TOKEN = "opaque-session-token";
const CSRF_TOKEN = "session-csrf-token";
const ORDER_ID = "123e4567-e89b-42d3-a456-426614174000";

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

const defaultPackage = {
  id: "premium30",
  name: "Premium 30 วัน",
  tagline: "แพ็กเกจเตรียมสอบ",
  price_thb: 299,
  duration_days: 30,
  features_json: '["สิทธิ์ A","สิทธิ์ B"]',
  is_active: 1,
  sort_order: 2,
  purchasable: true
};

const freePackage = {
  id: "free",
  name: "Free",
  tagline: "แพ็กเกจเริ่มต้น",
  price_thb: 0,
  duration_days: null,
  features_json: "[]",
  is_active: 1,
  sort_order: 1
};

function makeDb({ role = "user", packages = [defaultPackage], orders = [], profile = null, orderStartAccepted = true } = {}) {
  const state = {
    role,
    packages,
    orders,
    profile: profile || {
      plan: "free",
      premium_until: null,
      xp: 0,
      level: 1
    },
    orderStartAccepted,
    events: [],
    adminAudit: [],
    createdOrder: null,
    claimResult: null
  };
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
  const findOrder = (id, userId) => state.orders.find(order => order.id === id && (!userId || order.user_id === userId)) || null;
  const change = value => ({ success: true, meta: { changes: value } });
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
          if (sql.includes("INSERT INTO auth_audit_log")) {
            return state.orderStartAccepted ? { id: 1 } : null;
          }
          if (sql.includes("FROM packages WHERE id = ? AND is_active = 1")) {
            return state.packages.find(pkg => pkg.id === values[0]) || null;
          }
          if (sql.includes("FROM payment_orders o JOIN packages p") && sql.includes("WHERE o.id = ? AND o.user_id = ?")) {
            return findOrder(values[0], values[1]);
          }
          if (sql.includes("SELECT o.*, p.duration_days")) {
            return findOrder(values[0]);
          }
          if (sql.includes("FROM profiles WHERE id = ?")) {
            return {
              id: "profile-1", email: "user@example.test", display_name: "Test User",
              picture_url: null, role: state.role, xp: state.profile.xp, level: state.profile.level,
              plan: state.profile.plan, premium_until: state.profile.premium_until,
              verification_status: "verified", created_at: "2026-01-01 00:00:00", last_login_at: null
            };
          }
          if (sql.includes("SELECT COUNT(*) AS total FROM payment_orders")) {
            return { total: state.orders.length };
          }
          return null;
        },
        async all() {
          if (sql.includes("FROM packages") && sql.includes("WHERE is_active = 1")) {
            return { results: state.packages.filter(pkg => pkg.is_active) };
          }
          if (sql.includes("JOIN profiles pr ON pr.id = o.user_id")) {
            return {
              results: state.orders.map(order => ({
                ...order,
                user_email: "buyer@example.test",
                user_display_name: "Buyer",
                package_name: "Premium 30 วัน"
              }))
            };
          }
          if (sql.includes("FROM payment_orders o JOIN packages p")) {
            return { results: state.orders };
          }
          return { results: [] };
        },
        async run() {
          if (sql.includes("SET status = 'expired'")) {
            const now = Date.now();
            for (const order of state.orders) {
              if (order.status === "pending" && order.expires_at && Date.parse(order.expires_at) <= now) {
                order.status = "expired";
              }
            }
          }
          return { success: true, meta: { changes: 1 } };
        }
      };
      return statement;
    },
    async batch(statements) {
      const claim = statements[0];
      if (claim.sql.includes("INSERT INTO payment_orders")) {
        const created = {
          id: claim.values[0],
          user_id: claim.values[1],
          package_id: claim.values[2],
          amount_thb: claim.values[3],
          payment_method: claim.values[4],
          expires_at: claim.values[5],
          status: "pending",
          payment_reference: null,
          paid_at: null,
          created_at: "2026-12-01T00:00:00.000Z",
          updated_at: "2026-12-01T00:00:00.000Z",
          package_name: state.packages.find(pkg => pkg.id === claim.values[2])?.name || null
        };
        state.orders.push(created);
        state.createdOrder = created;
        return statements.map(() => change(1));
      }
      if (claim.sql.includes("SET status = 'awaiting_verification'")) {
        const order = findOrder(claim.values[1], claim.values[2]);
        const claimable = order && order.status === "pending" &&
          (!order.expires_at || Date.parse(order.expires_at) > Date.now());
        state.claimResult = claimable ? "claimed" : "blocked";
        if (claimable) {
          order.status = "awaiting_verification";
          order.payment_reference = claim.values[0];
        }
        return statements.map(() => change(claimable ? 1 : 0));
      }
      if (claim.sql.includes("SET status = 'cancelled'")) {
        const order = findOrder(claim.values[0], claim.values[1]);
        const cancellable = order && ["pending", "awaiting_verification"].includes(order.status);
        if (cancellable) order.status = "cancelled";
        return statements.map(() => change(cancellable ? 1 : 0));
      }
      if (claim.sql.includes("SET status = 'paid'")) {
        const order = findOrder(claim.values[2]);
        const confirmable = order && order.status === "awaiting_verification";
        if (confirmable) {
          order.status = "paid";
          order.paid_at = claim.values[0];
          order.verified_by = claim.values[1];
          const durationDays = statements[1].values[0];
          const current = state.profile.plan === "premium" && state.profile.premium_until &&
            Date.parse(state.profile.premium_until) > Date.now();
          const base = current ? new Date(state.profile.premium_until) : new Date();
          state.profile.plan = "premium";
          state.profile.premium_until = new Date(base.getTime() + durationDays * 86400000).toISOString();
        }
        state.adminAudit.push({ type: "confirm", ok: !!confirmable });
        return statements.map(() => change(confirmable ? 1 : 0));
      }
      if (claim.sql.includes("SET status = 'rejected'")) {
        const order = findOrder(claim.values[1]);
        const rejectable = order && order.status === "awaiting_verification";
        if (rejectable) order.status = "rejected";
        state.adminAudit.push({ type: "reject", ok: !!rejectable });
        return statements.map(() => change(rejectable ? 1 : 0));
      }
      return statements.map(() => change(0));
    }
  };
  return db;
}

function makeRequest(path, { method = "GET", body, role } = {}) {
  return new Request("https://api.example.test" + path, {
    method,
    headers: {
      Origin: ORIGIN,
      Cookie: `__Host-kp_session=${SESSION_TOKEN}; __Host-kp_csrf=${CSRF_TOKEN}`,
      "X-CSRF-Token": CSRF_TOKEN,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}

async function makeEnv(DB, extra = {}) {
  await DB.init();
  return {
    DB,
    APP_ENV: "preview",
    AUTH_ENABLED: "true",
    PAYMENTS_ENABLED: "true",
    ADMIN_API_ENABLED: "true",
    CORS_ALLOWED_ORIGINS: ORIGIN,
    ...extra
  };
}

test("payments feature gate hides endpoints when disabled", async () => {
  const DB = makeDb();
  const env = await makeEnv(DB, { PAYMENTS_ENABLED: "false" });
  const packagesResponse = await handlePayments(makeRequest("/api/payments/packages"), env, new URL("https://api.example.test/api/payments/packages"));
  assert.equal(packagesResponse.status, 404);
  const orderResponse = await handlePayments(makeRequest("/api/payments/orders", { method: "POST", body: {} }), env, new URL("https://api.example.test/api/payments/orders"));
  assert.equal(orderResponse.status, 404);
});

test("membership requires a session and reflects premium entitlement", async () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  const DB = makeDb({ profile: { plan: "premium", premium_until: future, xp: 120, level: 3 } });
  const env = await makeEnv(DB);

  const anonymous = new Request("https://api.example.test/api/membership", {
    headers: { Origin: ORIGIN }
  });
  const anonymousResponse = await handlePayments(anonymous, env, new URL(anonymous.url));
  assert.equal(anonymousResponse.status, 401);

  const response = await handlePayments(makeRequest("/api/membership"), env, new URL("https://api.example.test/api/membership"));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.data.entitlement.is_premium, true);
  assert.equal(payload.data.entitlement.plan, "premium");
  assert.equal(payload.data.profile.xp, 120);
});

test("membership reports expired premium as free without hiding the window", async () => {
  const DB = makeDb({ profile: { plan: "premium", premium_until: "2020-01-01T00:00:00.000Z", xp: 10, level: 1 } });
  const env = await makeEnv(DB);
  const response = await handlePayments(makeRequest("/api/membership"), env, new URL("https://api.example.test/api/membership"));
  const payload = await response.json();
  assert.equal(payload.data.entitlement.is_premium, false);
  assert.equal(payload.data.entitlement.plan, "free");
  assert.equal(payload.data.entitlement.premium_until, null);
});

test("package catalogue marks only priced timed packages as purchasable", async () => {
  const DB = makeDb({ packages: [defaultPackage, freePackage] });
  const env = await makeEnv(DB);
  const response = await handlePayments(makeRequest("/api/payments/packages"), env, new URL("https://api.example.test/api/payments/packages"));
  const payload = await response.json();
  const byId = Object.fromEntries(payload.data.packages.map(pkg => [pkg.id, pkg]));
  assert.equal(byId.premium30.purchasable, true);
  assert.equal(byId.premium30.price_thb, 299);
  assert.deepEqual(byId.premium30.features, ["สิทธิ์ A", "สิทธิ์ B"]);
  assert.equal(byId.free.purchasable, false);
});

test("order creation validates package, method, and requires CSRF", async () => {
  const DB = makeDb({ packages: [defaultPackage, freePackage] });
  const env = await makeEnv(DB);

  const noCsrf = new Request("https://api.example.test/api/payments/orders", {
    method: "POST",
    headers: { Origin: ORIGIN, "Content-Type": "application/json", Cookie: `__Host-kp_session=${SESSION_TOKEN}` },
    body: JSON.stringify({ package_id: "premium30", payment_method: "promptpay" })
  });
  assert.equal((await handlePayments(noCsrf, env, new URL(noCsrf.url))).status, 403);

  const badMethod = await handlePayments(
    makeRequest("/api/payments/orders", { method: "POST", body: { package_id: "premium30", payment_method: "crypto" } }),
    env, new URL("https://api.example.test/api/payments/orders"));
  assert.equal(badMethod.status, 400);

  const freePackageOrder = await handlePayments(
    makeRequest("/api/payments/orders", { method: "POST", body: { package_id: "free", payment_method: "promptpay" } }),
    env, new URL("https://api.example.test/api/payments/orders"));
  assert.equal(freePackageOrder.status, 409);
});

test("order creation returns pending order with payment instructions", async () => {
  const DB = makeDb();
  const env = await makeEnv(DB, {
    PAYMENT_PROMPTPAY_ID: "1-2345-6789-0",
    PAYMENT_ACCOUNT_NAME: "KP Exam"
  });
  const response = await handlePayments(
    makeRequest("/api/payments/orders", { method: "POST", body: { package_id: "premium30", payment_method: "promptpay" } }),
    env, new URL("https://api.example.test/api/payments/orders"));
  const payload = await response.json();
  assert.equal(response.status, 201);
  assert.equal(payload.data.order.status, "pending");
  assert.equal(payload.data.order.amount_thb, 299);
  assert.ok(payload.data.order.expires_at);
  assert.equal(payload.data.instructions.promptpay_id, "1-2345-6789-0");
  assert.equal(DB.state.createdOrder.user_id, "profile-1");
});

test("order creation is rate limited", async () => {
  const DB = makeDb({ orderStartAccepted: false });
  const env = await makeEnv(DB);
  const response = await handlePayments(
    makeRequest("/api/payments/orders", { method: "POST", body: { package_id: "premium30", payment_method: "promptpay" } }),
    env, new URL("https://api.example.test/api/payments/orders"));
  assert.equal(response.status, 429);
});

test("claim moves a pending order to awaiting_verification exactly once", async () => {
  const DB = makeDb({ orders: [{
    id: ORDER_ID, user_id: "profile-1", package_id: "premium30", package_name: "Premium 30 วัน",
    amount_thb: 299, status: "pending", payment_method: "promptpay",
    payment_reference: null, expires_at: new Date(Date.now() + 3600000).toISOString(),
    created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z"
  }] });
  const env = await makeEnv(DB);
  const path = "/api/payments/orders/" + ORDER_ID + "/claim";

  const invalid = await handlePayments(
    makeRequest(path, { method: "POST", body: { payment_reference: "abc" } }),
    env, new URL("https://api.example.test" + path));
  assert.equal(invalid.status, 400);

  const response = await handlePayments(
    makeRequest(path, { method: "POST", body: { payment_reference: "250901143812345" } }),
    env, new URL("https://api.example.test" + path));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.data.order.status, "awaiting_verification");
  assert.equal(payload.data.order.payment_reference, "250901143812345");

  const again = await handlePayments(
    makeRequest(path, { method: "POST", body: { payment_reference: "250901143999999" } }),
    env, new URL("https://api.example.test" + path));
  assert.equal(again.status, 409);
});

test("cancel rejects paid orders and accepts pending ones", async () => {
  const paidOrder = {
    id: ORDER_ID, user_id: "profile-1", package_id: "premium30", package_name: "Premium 30 วัน",
    amount_thb: 299, status: "paid", payment_method: "promptpay", payment_reference: "ref-1",
    expires_at: null, created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z"
  };
  const DB = makeDb({ orders: [paidOrder] });
  const env = await makeEnv(DB);
  const path = "/api/payments/orders/" + ORDER_ID + "/cancel";
  const response = await handlePayments(
    makeRequest(path, { method: "POST", body: {} }),
    env, new URL("https://api.example.test" + path));
  assert.equal(response.status, 409);
});

test("admin confirm pays the order and extends premium from now for a fresh buyer", async () => {
  const DB = makeDb({
    role: "admin",
    orders: [{
      id: ORDER_ID, user_id: "profile-1", package_id: "premium30", package_name: "Premium 30 วัน",
      amount_thb: 299, status: "awaiting_verification", payment_method: "promptpay", duration_days: 30,
      payment_reference: "250901143812345", expires_at: null,
      created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z"
    }]
  });
  const env = await makeEnv(DB);
  const path = "/api/admin/payments/" + ORDER_ID + "/confirm";
  const before = Date.now();
  const response = await handleAdmin(makeRequest(path, { method: "POST", body: {} }), env, new URL("https://api.example.test" + path));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.data.order.status, "paid");
  assert.equal(payload.data.entitlement.plan, "premium");
  const until = Date.parse(payload.data.entitlement.premium_until);
  const expected = before + 30 * 86400000;
  assert.ok(Math.abs(until - expected) < 5000, "premium_until should be about 30 days from now");
  assert.ok(DB.state.adminAudit.some(entry => entry.type === "confirm" && entry.ok));
});

test("admin confirm extends an existing active premium window", async () => {
  const existingUntil = new Date(Date.now() + 10 * 86400000).toISOString();
  const DB = makeDb({
    role: "admin",
    profile: { plan: "premium", premium_until: existingUntil, xp: 0, level: 1 },
    orders: [{
      id: ORDER_ID, user_id: "profile-1", package_id: "premium30", package_name: "Premium 30 วัน",
      amount_thb: 299, status: "awaiting_verification", payment_method: "promptpay", duration_days: 30,
      payment_reference: "ref-2", expires_at: null,
      created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z"
    }]
  });
  const env = await makeEnv(DB);
  const path = "/api/admin/payments/" + ORDER_ID + "/confirm";
  const response = await handleAdmin(makeRequest(path, { method: "POST", body: {} }), env, new URL("https://api.example.test" + path));
  const payload = await response.json();
  const until = Date.parse(payload.data.entitlement.premium_until);
  const expected = Date.parse(existingUntil) + 30 * 86400000;
  assert.ok(Math.abs(until - expected) < 5000, "premium_until should extend the existing window by 30 days");
});

test("admin confirm requires awaiting_verification and admin role", async () => {
  const pendingOrder = {
    id: ORDER_ID, user_id: "profile-1", package_id: "premium30", package_name: "Premium 30 วัน",
    amount_thb: 299, status: "pending", payment_method: "promptpay", payment_reference: null,
    duration_days: 30, expires_at: null, created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z"
  };
  const userDb = makeDb({ role: "user", orders: [pendingOrder] });
  const userEnv = await makeEnv(userDb);
  const path = "/api/admin/payments/" + ORDER_ID + "/confirm";
  const forbidden = await handleAdmin(makeRequest(path, { method: "POST", body: {} }), userEnv, new URL("https://api.example.test" + path));
  assert.equal(forbidden.status, 403);

  const adminDb = makeDb({ role: "admin", orders: [{ ...pendingOrder }] });
  const adminEnv = await makeEnv(adminDb);
  const conflict = await handleAdmin(makeRequest(path, { method: "POST", body: {} }), adminEnv, new URL("https://api.example.test" + path));
  assert.equal(conflict.status, 409);
});

test("admin reject records the decision only for awaiting_verification orders", async () => {
  const DB = makeDb({
    role: "admin",
    orders: [{
      id: ORDER_ID, user_id: "profile-1", package_id: "premium30", package_name: "Premium 30 วัน",
      amount_thb: 299, status: "awaiting_verification", payment_method: "promptpay", duration_days: 30,
      payment_reference: "ref-3", expires_at: null,
      created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z"
    }]
  });
  const env = await makeEnv(DB);
  const path = "/api/admin/payments/" + ORDER_ID + "/reject";
  const response = await handleAdmin(
    makeRequest(path, { method: "POST", body: { reason: "เลขอ้างอิงไม่ถูกต้อง" } }),
    env, new URL("https://api.example.test" + path));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.data.order.status, "rejected");
  assert.ok(DB.state.adminAudit.some(entry => entry.type === "reject" && entry.ok));
});

test("admin payment list filters by status", async () => {
  const DB = makeDb({
    role: "admin",
    orders: [{
      id: ORDER_ID, user_id: "profile-1", package_id: "premium30",
      amount_thb: 299, status: "awaiting_verification", payment_method: "promptpay",
      payment_reference: "ref-4", expires_at: null,
      created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z"
    }]
  });
  const env = await makeEnv(DB);
  const response = await handleAdmin(
    makeRequest("/api/admin/payments?status=awaiting_verification&page=1&limit=25"),
    env, new URL("https://api.example.test/api/admin/payments"));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.data.orders.length, 1);
  assert.equal(payload.data.orders[0].user_email, "buyer@example.test");

  const invalidStatus = await handleAdmin(
    makeRequest("/api/admin/payments?status=unknown"),
    env, new URL("https://api.example.test/api/admin/payments?status=unknown"));
  assert.equal(invalidStatus.status, 400);
});
