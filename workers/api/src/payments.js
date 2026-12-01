import { getAuthenticatedSession, verifySessionCsrf } from "./auth.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  }
});

const fail = (code, message, status) => json({ error: code, message }, status);
const MAX_BODY_BYTES = 64 * 1024;
const ORDER_TTL_HOURS = 24;
const ALLOWED_PAYMENT_METHODS = new Set(["promptpay", "bank_transfer"]);
const ORDER_START_LIMIT = 5;

async function readJson(request) {
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > MAX_BODY_BYTES) return { error: "BODY_TOO_LARGE" };
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) return { error: "BODY_TOO_LARGE" };
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value)
      ? { value }
      : { error: "INVALID_JSON" };
  } catch {
    return { error: "INVALID_JSON" };
  }
}

async function authenticatedMutation(request, env) {
  const session = await getAuthenticatedSession(request, env);
  if (!session) return { error: fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบก่อนใช้งาน", 401) };
  if (!await verifySessionCsrf(request, env, session)) {
    return { error: fail("CSRF_INVALID", "คำขอไม่ผ่านการตรวจสอบความปลอดภัย กรุณาโหลดหน้าเว็บใหม่", 403) };
  }
  return { session };
}

const isUuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function parsePackageFeatures(value) {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed.map(item => String(item)) : [];
  } catch {
    return [];
  }
}

function isPurchasable(pkg) {
  return Number(pkg.price_thb) > 0 && pkg.duration_days != null && Number(pkg.duration_days) > 0;
}

function premiumActive(profile) {
  if (!profile || profile.plan !== "premium" || !profile.premium_until) return false;
  const until = Date.parse(profile.premium_until);
  return Number.isFinite(until) && until > Date.now();
}

export function serializeOrder(row) {
  return {
    id: row.id,
    package_id: row.package_id,
    package_name: row.package_name ?? null,
    amount_thb: Number(row.amount_thb || 0),
    status: row.status,
    payment_method: row.payment_method,
    payment_reference: row.payment_reference ?? null,
    expires_at: row.expires_at ?? null,
    paid_at: row.paid_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

async function expireStaleOrders(env, userId) {
  await env.DB.prepare(
    `UPDATE payment_orders
        SET status = 'expired', updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND status = 'pending'
        AND expires_at IS NOT NULL AND datetime(expires_at) <= datetime('now')`
  ).bind(userId).run();
}

async function allowOrderStart(env, profileId) {
  const accepted = await env.DB.prepare(
    `INSERT INTO auth_audit_log (profile_id, event_type, event_detail)
     SELECT ?, 'payment_order_start', 'api'
      WHERE (
        SELECT COUNT(*) FROM auth_audit_log
         WHERE profile_id = ? AND event_type = 'payment_order_start'
           AND created_at >= datetime('now', '-1 hour')
      ) < ?
     RETURNING id`
  ).bind(profileId, profileId, ORDER_START_LIMIT).first();
  return !!accepted;
}

async function loadOwnedOrder(env, orderId, profileId) {
  return env.DB.prepare(
    `SELECT o.*, p.name AS package_name
       FROM payment_orders o JOIN packages p ON p.id = o.package_id
      WHERE o.id = ? AND o.user_id = ?
      LIMIT 1`
  ).bind(orderId, profileId).first();
}

function paymentInstructions(pkg, method, env) {
  if (method === "promptpay") {
    return {
      promptpay_id: env.PAYMENT_PROMPTPAY_ID || null,
      account_name: env.PAYMENT_ACCOUNT_NAME || null,
      note: env.PAYMENT_PROMPTPAY_ID
        ? "โอนเงินผ่าน PromptPay ตามจำนวนเงินของคำสั่งซื้อ แล้วกรอกเลขอ้างอิงธุรกรรม"
        : "ช่องทาง PromptPay ยังไม่ได้ตั้งค่าในระบบ กรุณาติดต่อทีมงาน"
    };
  }
  return {
    bank_name: env.PAYMENT_BANK_NAME || null,
    account_number: env.PAYMENT_ACCOUNT_NUMBER || null,
    account_name: env.PAYMENT_ACCOUNT_NAME || null,
    note: env.PAYMENT_ACCOUNT_NUMBER
      ? "โอนเงินผ่านธนาคารตามจำนวนเงินของคำสั่งซื้อ แล้วกรอกเลขอ้างอิงธุรกรรม"
      : "บัญชีธนาคารสำหรับชำระเงินยังไม่ได้ตั้งค่าในระบบ กรุณาติดต่อทีมงาน"
  };
}

async function getPackages(env) {
  const result = await env.DB.prepare(
    `SELECT id, name, tagline, price_thb, duration_days, features_json, sort_order
       FROM packages
      WHERE is_active = 1
      ORDER BY sort_order, id`
  ).all();
  const packages = (result.results || []).map(row => ({
    id: row.id,
    name: row.name,
    tagline: row.tagline,
    price_thb: Number(row.price_thb || 0),
    duration_days: row.duration_days == null ? null : Number(row.duration_days),
    features: parsePackageFeatures(row.features_json),
    purchasable: isPurchasable(row)
  }));
  return json({ data: { packages } });
}

async function getMembership(env, session) {
  const profile = await env.DB.prepare(
    `SELECT id, email, display_name, picture_url, role, xp, level, plan,
            premium_until, verification_status, created_at, last_login_at
       FROM profiles WHERE id = ? LIMIT 1`
  ).bind(session.profile_id).first();
  if (!profile) return fail("PROFILE_NOT_FOUND", "ไม่พบข้อมูลสมาชิก", 404);

  await expireStaleOrders(env, session.profile_id);
  const orders = await env.DB.prepare(
    `SELECT o.*, p.name AS package_name
       FROM payment_orders o JOIN packages p ON p.id = o.package_id
      WHERE o.user_id = ?
      ORDER BY o.created_at DESC, o.id DESC LIMIT 10`
  ).bind(session.profile_id).all();

  return json({ data: {
    profile: {
      email: profile.email,
      display_name: profile.display_name,
      picture_url: profile.picture_url ?? null,
      role: profile.role,
      xp: Number(profile.xp || 0),
      level: Number(profile.level || 1),
      verification_status: profile.verification_status,
      member_since: profile.created_at
    },
    entitlement: {
      plan: premiumActive(profile) ? "premium" : (profile.plan === "premium" ? "free" : (profile.plan || "free")),
      is_premium: premiumActive(profile),
      premium_until: premiumActive(profile) ? profile.premium_until : null
    },
    recent_orders: (orders.results || []).map(serializeOrder)
  } });
}

async function createOrder(request, env) {
  const auth = await authenticatedMutation(request, env);
  if (auth.error) return auth.error;
  if (!await allowOrderStart(env, auth.session.profile_id)) {
    return fail("ORDER_RATE_LIMITED", "สร้างคำสั่งซื้อบ่อยเกินไป กรุณาลองใหม่ภายหลัง", 429);
  }

  const parsed = await readJson(request);
  if (parsed.error) {
    return parsed.error === "BODY_TOO_LARGE"
      ? fail("BODY_TOO_LARGE", "ข้อมูลคำขอมีขนาดใหญ่เกินไป", 413)
      : fail("INVALID_JSON", "รูปแบบ JSON ไม่ถูกต้อง", 400);
  }
  const { package_id: packageId, payment_method: method } = parsed.value;
  if (typeof packageId !== "string" || !/^[a-z0-9-]{2,64}$/.test(packageId)) {
    return fail("INVALID_PACKAGE", "รหัสแพ็กเกจไม่ถูกต้อง", 400);
  }
  if (!ALLOWED_PAYMENT_METHODS.has(method)) {
    return fail("INVALID_PAYMENT_METHOD", "ช่องทางชำระเงินไม่ถูกต้อง", 400);
  }

  const pkg = await env.DB.prepare(
    "SELECT id, name, price_thb, duration_days FROM packages WHERE id = ? AND is_active = 1 LIMIT 1"
  ).bind(packageId).first();
  if (!pkg) return fail("PACKAGE_NOT_FOUND", "ไม่พบแพ็กเกจหรือแพ็กเกจยังไม่เปิดขาย", 404);
  if (!isPurchasable(pkg)) {
    return fail("PACKAGE_NOT_PURCHASABLE", "แพ็กเกจนี้ไม่เปิดให้สั่งซื้อผ่านระบบ กรุณาติดต่อทีมงาน", 409);
  }

  await expireStaleOrders(env, auth.session.profile_id);
  const orderId = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO payment_orders
         (id, user_id, package_id, amount_thb, status, payment_method, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pending', ?,
         strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+' || ? || ' hours'),
         CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
    ).bind(orderId, auth.session.profile_id, pkg.id, Number(pkg.price_thb), method, ORDER_TTL_HOURS),
    env.DB.prepare(
      "INSERT INTO payment_events (order_id, event_type, event_detail, actor_profile_id) VALUES (?, 'order_created', ?, ?)"
    ).bind(orderId, JSON.stringify({ package_id: pkg.id, amount_thb: Number(pkg.price_thb), method }), auth.session.profile_id)
  ]);

  const order = await loadOwnedOrder(env, orderId, auth.session.profile_id);
  return json({ data: {
    order: serializeOrder(order),
    instructions: paymentInstructions(pkg, method, env)
  } }, 201);
}

async function listOrders(env, session, url) {
  const page = Number(url.searchParams.get("page") || 1);
  const limit = Number(url.searchParams.get("limit") || 20);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    return fail("INVALID_PAGINATION", "page ต้องเป็นจำนวนเต็มบวก และ limit ต้องอยู่ระว่าง 1–50", 400);
  }
  await expireStaleOrders(env, session.profile_id);
  const offset = (page - 1) * limit;
  const [countRow, rows] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS total FROM payment_orders WHERE user_id = ?")
      .bind(session.profile_id).first(),
    env.DB.prepare(
      `SELECT o.*, p.name AS package_name
         FROM payment_orders o JOIN packages p ON p.id = o.package_id
        WHERE o.user_id = ?
        ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?`
    ).bind(session.profile_id, limit, offset).all()
  ]);
  const total = Number(countRow?.total || 0);
  return json({ data: {
    orders: (rows.results || []).map(serializeOrder),
    pagination: { page, limit, total, total_pages: Math.ceil(total / limit) }
  } });
}

async function getOrder(env, session, orderId) {
  if (!isUuid(orderId)) return fail("INVALID_ORDER_ID", "รหัสคำสั่งซื้อไม่ถูกต้อง", 400);
  const order = await loadOwnedOrder(env, orderId, session.profile_id);
  if (!order) return fail("ORDER_NOT_FOUND", "ไม่พบคำสั่งซื้อนี้", 404);
  return json({ data: { order: serializeOrder(order) } });
}

async function claimOrder(request, env, session, orderId) {
  if (!isUuid(orderId)) return fail("INVALID_ORDER_ID", "รหัสคำสั่งซื้อไม่ถูกต้อง", 400);
  const auth = await authenticatedMutation(request, env);
  if (auth.error) return auth.error;
  const parsed = await readJson(request);
  if (parsed.error) {
    return parsed.error === "BODY_TOO_LARGE"
      ? fail("BODY_TOO_LARGE", "ข้อมูลคำขอมีขนาดใหญ่เกินไป", 413)
      : fail("INVALID_JSON", "รูปแบบ JSON ไม่ถูกต้อง", 400);
  }
  const reference = typeof parsed.value.payment_reference === "string"
    ? parsed.value.payment_reference.trim()
    : "";
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{5,63}$/.test(reference)) {
    return fail("INVALID_PAYMENT_REFERENCE", "เลขอ้างอิงธุรกรรมต้องเป็นตัวอักษรหรือตัวเลข 6–64 ตัว", 400);
  }

  const result = await env.DB.batch([
    env.DB.prepare(
      `UPDATE payment_orders
          SET status = 'awaiting_verification', payment_reference = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ? AND status = 'pending'
          AND (expires_at IS NULL OR datetime(expires_at) > datetime('now'))`
    ).bind(reference, orderId, session.profile_id),
    env.DB.prepare(
      `INSERT INTO payment_events (order_id, event_type, event_detail, actor_profile_id)
       SELECT ?, 'payment_claimed', ?, ?
        WHERE EXISTS (
          SELECT 1 FROM payment_orders
           WHERE id = ? AND user_id = ? AND status = 'awaiting_verification'
             AND payment_reference = ?
        )`
    ).bind(orderId, JSON.stringify({ reference }), session.profile_id, orderId, session.profile_id, reference)
  ]);
  const claimed = Number(result?.[0]?.meta?.changes ?? result?.[0]?.changes ?? 0) === 1;
  if (!claimed) {
    const order = await loadOwnedOrder(env, orderId, session.profile_id);
    if (order?.status === "awaiting_verification") {
      return fail("ORDER_ALREADY_CLAIMED", "คำสั่งซื้อนี้รอตรวจสอบการชำระเงินอยู่แล้ว", 409);
    }
    return fail("ORDER_NOT_CLAIMABLE", "คำสั่งซื้อนี้ไม่อยู่ในสถานะที่แจ้งชำระเงินได้", 409);
  }
  const order = await loadOwnedOrder(env, orderId, session.profile_id);
  return json({ data: { order: serializeOrder(order) } });
}

async function cancelOrder(request, env, session, orderId) {
  if (!isUuid(orderId)) return fail("INVALID_ORDER_ID", "รหัสคำสั่งซื้อไม่ถูกต้อง", 400);
  const auth = await authenticatedMutation(request, env);
  if (auth.error) return auth.error;
  const result = await env.DB.batch([
    env.DB.prepare(
      `UPDATE payment_orders
          SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ? AND status IN ('pending', 'awaiting_verification')`
    ).bind(orderId, session.profile_id),
    env.DB.prepare(
      `INSERT INTO payment_events (order_id, event_type, event_detail, actor_profile_id)
       SELECT ?, 'order_cancelled', NULL, ?
        WHERE EXISTS (
          SELECT 1 FROM payment_orders WHERE id = ? AND user_id = ? AND status = 'cancelled'
        )`
    ).bind(orderId, session.profile_id, orderId, session.profile_id)
  ]);
  const cancelled = Number(result?.[0]?.meta?.changes ?? result?.[0]?.changes ?? 0) === 1;
  if (!cancelled) {
    const order = await loadOwnedOrder(env, orderId, session.profile_id);
    if (!order) return fail("ORDER_NOT_FOUND", "ไม่พบคำสั่งซื้อนี้", 404);
    return fail("ORDER_NOT_CANCELLABLE", "คำสั่งซื้อที่ชำระเงินแล้วหรือปิดไปแล้วยกเลิกไม่ได้", 409);
  }
  const order = await loadOwnedOrder(env, orderId, session.profile_id);
  return json({ data: { order: serializeOrder(order) } });
}

export async function handlePayments(request, env, url) {
  if (url.pathname === "/api/membership") {
    if (env.AUTH_ENABLED !== "true") {
      return fail("MEMBERSHIP_NOT_ENABLED", "ระบบสมาชิกยังไม่เปิดใช้งานใน Environment นี้", 404);
    }
    try {
      const session = await getAuthenticatedSession(request, env);
      if (!session) return fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบเพื่อดูข้อมูลสมาชิก", 401);
      return await getMembership(env, session);
    } catch {
      return fail("INTERNAL_ERROR", "เกิดข้อผิดพลาดในการประมวลผลข้อมูลสมาชิก", 500);
    }
  }

  if (env.PAYMENTS_ENABLED !== "true" || env.AUTH_ENABLED !== "true") {
    return fail("PAYMENTS_NOT_ENABLED", "ระบบชำระเงินยังไม่เปิดใช้งานใน Environment นี้", 404);
  }
  try {
    if (request.method === "GET" && url.pathname === "/api/payments/packages") {
      return await getPackages(env);
    }
    if (request.method === "POST" && url.pathname === "/api/payments/orders") {
      return await createOrder(request, env);
    }
    if (request.method === "GET" && url.pathname === "/api/payments/orders") {
      const session = await getAuthenticatedSession(request, env);
      if (!session) return fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบเพื่อดูคำสั่งซื้อ", 401);
      return await listOrders(env, session, url);
    }
    const orderMatch = url.pathname.match(new RegExp("^/api/payments/orders/([^/]+)$"));
    if (request.method === "GET" && orderMatch) {
      const session = await getAuthenticatedSession(request, env);
      if (!session) return fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบเพื่อดูคำสั่งซื้อ", 401);
      return await getOrder(env, session, decodeURIComponent(orderMatch[1]));
    }
    const claimMatch = url.pathname.match(new RegExp("^/api/payments/orders/([^/]+)/claim$"));
    if (request.method === "POST" && claimMatch) {
      const session = await getAuthenticatedSession(request, env);
      if (!session) return fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบก่อนแจ้งชำระเงิน", 401);
      return await claimOrder(request, env, session, decodeURIComponent(claimMatch[1]));
    }
    const cancelMatch = url.pathname.match(new RegExp("^/api/payments/orders/([^/]+)/cancel$"));
    if (request.method === "POST" && cancelMatch) {
      const session = await getAuthenticatedSession(request, env);
      if (!session) return fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบก่อนยกเลิกคำสั่งซื้อ", 401);
      return await cancelOrder(request, env, session, decodeURIComponent(cancelMatch[1]));
    }
    return null;
  } catch {
    return fail("INTERNAL_ERROR", "เกิดข้อผิดพลาดในการประมวลผลระบบชำระเงิน", 500);
  }
}

export { premiumActive };
