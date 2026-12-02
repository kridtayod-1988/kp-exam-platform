import { verifySessionCsrf } from "./auth.js";
import { requireAdmin } from "./authz.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const fail = (code, message, status = 400) => json({ error: code, message }, status);
const MAX_BODY_BYTES = 256 * 1024;

async function readJson(request) {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return { error: "BODY_TOO_LARGE" };
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value)
      ? { value } : { error: "INVALID_JSON" };
  } catch { return { error: "INVALID_JSON" }; }
}

function parseChoices(value) {
  try { return Array.isArray(value) ? value : JSON.parse(value); }
  catch { return []; }
}

function validateGeneratedQuestion(q) {
  return q && typeof q.question_text === "string" && q.question_text.trim().length > 0 &&
    q.question_text.length <= 10000 &&
    (q.passage == null || (typeof q.passage === "string" && q.passage.length <= 20000)) &&
    Array.isArray(q.choices) && q.choices.length >= 2 && q.choices.length <= 6 &&
    q.choices.every(c => typeof c === "string" && c.trim().length > 0 && c.length <= 500) &&
    Number.isSafeInteger(q.correct_index) && q.correct_index >= 0 && q.correct_index < q.choices.length &&
    typeof q.explanation === "string" && q.explanation.trim().length > 0 &&
    ["easy", "medium", "hard"].includes(q.difficulty);
}

async function generateWithGemini(env, { group, subcategory, count, difficulty }) {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) return { error: fail("AI_PROVIDER_NOT_CONFIGURED", "ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Worker Staging", 503) };
  const model = String(env.GEMINI_MODEL || "gemini-2.5-flash").trim();
  if (!/^[a-zA-Z0-9._-]{2,100}$/.test(model)) return { error: fail("AI_MODEL_INVALID", "ชื่อ Gemini model ไม่ถูกต้อง", 500) };

  const prompt = [
    "คุณเป็นผู้ออกข้อสอบสำหรับการเตรียมสอบภาค ก. ของสำนักงาน ก.พ. ประเทศไทย",
    "สร้างข้อสอบใหม่ที่เป็นต้นฉบับ ห้ามอ้างว่าเป็นข้อสอบจริงหรือข้อสอบทางการ และห้ามคัดลอกข้อสอบมีลิขสิทธิ์",
    "ข้อสอบต้องตรงกับหมวดวิชาและหลักสูตรที่ระบุ มีโจทย์ชัดเจน ตัวเลือกไม่กำกวม และเฉลยอธิบายเหตุผล",
    "ตอบกลับเป็น JSON object เท่านั้น ไม่มี Markdown ไม่มีข้อความนำหน้า รูปแบบ { questions: [...] }",
    "แต่ละข้อมี question_text, passage (string หรือ null), choices (array 4 strings), correct_index (0-based integer), explanation, difficulty (easy|medium|hard)",
    "ห้ามใช้ correct_index ที่เกินจำนวน choices และห้ามสร้างตัวเลือกซ้ำ",
    "หมวดวิชา: " + group.name + " (" + group.slug + ")",
    "หมวดย่อย: " + (subcategory?.name || "ไม่ระบุ") + " (" + (subcategory?.slug || "none") + ")",
    "จำนวนข้อที่ต้องสร้าง: " + count,
    "ระดับความยาก: " + difficulty,
    "ใช้ภาษาไทยเป็นหลัก ยกเว้นข้อสอบภาษาอังกฤษซึ่งให้ใช้ภาษาอังกฤษในโจทย์ตามความเหมาะสม"
  ].join("\n");

  let response;
  try {
    response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) +
        ":generateContent",
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.65,
            maxOutputTokens: Math.min(30000, Math.max(3000, count * 700))
          }
        })
      }
    );
  } catch {
    return { error: fail("AI_PROVIDER_UNAVAILABLE", "ไม่สามารถเชื่อมต่อ Gemini ได้ในขณะนี้", 502) };
  }
  if (!response.ok) {
    const status = response.status;
    return { error: fail(status === 429 ? "AI_RATE_LIMITED" : "AI_PROVIDER_ERROR",
      status === 429 ? "Gemini ใช้งานเกินโควตาชั่วคราว กรุณาลองใหม่ภายหลัง" : "Gemini ไม่สามารถสร้างข้อสอบได้", status === 429 ? 429 : 502) };
  }
  let payload;
  try { payload = await response.json(); }
  catch { return { error: fail("AI_RESPONSE_INVALID", "Gemini ส่งข้อมูลกลับมาไม่ถูกต้อง", 502) }; }
  const text = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("") || "";
  let decoded;
  try {
    const cleaned = text.trim().replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/i, "");
    decoded = JSON.parse(cleaned);
  } catch {
    return { error: fail("AI_RESPONSE_INVALID", "ไม่สามารถอ่าน JSON ข้อสอบที่ Gemini สร้างได้", 502) };
  }
  if (!Array.isArray(decoded.questions) || decoded.questions.length !== count ||
      !decoded.questions.every(validateGeneratedQuestion)) {
    return { error: fail("AI_OUTPUT_VALIDATION_FAILED", "ข้อสอบที่ AI สร้างไม่ครบจำนวนหรือไม่ผ่านการตรวจรูปแบบ กรุณาสร้างใหม่", 422) };
  }
  return { questions: decoded.questions };
}

async function getCatalog(env) {
  const [groups, subjects] = await Promise.all([
    env.DB.prepare("SELECT id, name, slug FROM subject_groups WHERE is_active = 1 ORDER BY sort_order, name").all(),
    env.DB.prepare("SELECT id, subject_group_id, name, slug FROM subcategories WHERE is_active = 1 ORDER BY sort_order, name").all()
  ]);
  return json({ data: { subject_groups: groups.results || [], subcategories: subjects.results || [] } });
}

async function generateBatch(request, env, adminId) {
  const parsed = await readJson(request);
  if (parsed.error) return fail(parsed.error, "ข้อมูลคำขอไม่ถูกต้อง", parsed.error === "BODY_TOO_LARGE" ? 413 : 400);
  const value = parsed.value;
  const count = value.count;
  if (!Number.isSafeInteger(count) || count < 1 || count > 40) return fail("INVALID_COUNT", "สร้างได้ครั้งละ 1–40 ข้อ", 400);
  if (value.provider != null && value.provider !== "gemini") return fail("UNSUPPORTED_PROVIDER", "ขณะนี้รองรับ Gemini เท่านั้น", 400);
  const difficulty = value.difficulty || "mixed";
  if (!["mixed", "easy", "medium", "hard"].includes(difficulty)) return fail("INVALID_DIFFICULTY", "ระดับความยากไม่ถูกต้อง", 400);
  if (typeof value.subject_group_id !== "string" || !value.subject_group_id.trim()) return fail("INVALID_SUBJECT_GROUP", "กรุณาเลือกหมวดวิชา", 400);

  const group = await env.DB.prepare(
    "SELECT id, name, slug FROM subject_groups WHERE id = ? AND is_active = 1"
  ).bind(value.subject_group_id).first();
  if (!group) return fail("SUBJECT_GROUP_NOT_FOUND", "ไม่พบหมวดวิชาที่เปิดใช้งาน", 404);
  let subcategory = null;
  if (value.subcategory_id != null) {
    subcategory = await env.DB.prepare(
      "SELECT id, name, slug FROM subcategories WHERE id = ? AND subject_group_id = ? AND is_active = 1"
    ).bind(value.subcategory_id, group.id).first();
    if (!subcategory) return fail("SUBCATEGORY_NOT_FOUND", "หมวดย่อยไม่อยู่ในหมวดวิชาที่เลือก", 422);
  }

  const generated = await generateWithGemini(env, { group, subcategory, count, difficulty });
  if (generated.error) return generated.error;

  const batchId = crypto.randomUUID();
  const statements = [env.DB.prepare(
    `INSERT INTO ai_simulation_batches
      (id, created_by, provider, model, subject_group_id, subcategory_id,
       requested_count, status, generation_notes)
     VALUES (?, ?, 'gemini', ?, ?, ?, ?, 'reviewing', ?)`
  ).bind(batchId, adminId, env.GEMINI_MODEL || "gemini-2.5-flash",
    group.id, subcategory?.id ?? null, count,
    JSON.stringify({ difficulty, generated_by: "admin_ai_generator" }))];

  for (const q of generated.questions) {
    statements.push(env.DB.prepare(
      `INSERT INTO ai_simulation_questions
        (batch_id, subject_group_id, subcategory_id, question_text, passage,
         choices, correct_index, explanation, difficulty)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(batchId, group.id, subcategory?.id ?? null, q.question_text.trim(),
      q.passage ?? null, JSON.stringify(q.choices), q.correct_index,
      q.explanation.trim(), q.difficulty));
  }
  await env.DB.batch(statements);
  return json({ data: { batch_id: batchId, status: "reviewing", generated_count: generated.questions.length } }, 201);
}

async function listBatches(env, url) {
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 25)));
  if (!Number.isSafeInteger(page) || !Number.isSafeInteger(limit)) return fail("INVALID_PAGINATION", "page/limit ไม่ถูกต้อง", 400);
  const rows = await env.DB.prepare(
    `SELECT b.id, b.provider, b.model, b.subject_group_id, sg.name AS subject_group_name,
            b.subcategory_id, sc.name AS subcategory_name, b.requested_count, b.status,
            b.created_at, b.reviewed_at, b.published_at,
            COUNT(q.id) AS actual_count,
            SUM(CASE WHEN q.review_status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
            SUM(CASE WHEN q.review_status = 'approved' THEN 1 ELSE 0 END) AS approved_count,
            SUM(CASE WHEN q.review_status = 'rejected' THEN 1 ELSE 0 END) AS rejected_count
       FROM ai_simulation_batches b
       JOIN subject_groups sg ON sg.id = b.subject_group_id
       LEFT JOIN subcategories sc ON sc.id = b.subcategory_id
       LEFT JOIN ai_simulation_questions q ON q.batch_id = b.id
      GROUP BY b.id
      ORDER BY b.created_at DESC LIMIT ? OFFSET ?`
  ).bind(limit, (page - 1) * limit).all();
  return json({ data: { batches: rows.results || [] }, pagination: { page, limit } });
}

async function listQuestions(env, url) {
  const batchId = url.searchParams.get("batch_id");
  if (!batchId || batchId.length > 64) return fail("BATCH_ID_REQUIRED", "กรุณาระบุ batch_id", 400);
  const rows = await env.DB.prepare(
    `SELECT id, batch_id, subject_group_id, subcategory_id, question_text, passage,
            choices, correct_index, explanation, difficulty, review_status, review_note,
            reviewed_by, reviewed_at, published_at, created_at
       FROM ai_simulation_questions WHERE batch_id = ? ORDER BY id`
  ).bind(batchId).all();
  return json({ data: { questions: (rows.results || []).map(row => ({ ...row, choices: parseChoices(row.choices) })) } });
}

async function reviewQuestion(request, env, questionId, adminId) {
  if (!/^\d+$/.test(questionId)) return fail("INVALID_QUESTION_ID", "รหัสข้อสอบไม่ถูกต้อง", 400);
  const parsed = await readJson(request);
  if (parsed.error) return fail(parsed.error, "ข้อมูลคำขอไม่ถูกต้อง", 400);
  const v = parsed.value;
  const status = v.review_status;
  if (!["approved", "rejected", "needs_revision", "pending"].includes(status)) return fail("INVALID_REVIEW_STATUS", "สถานะตรวจข้อสอบไม่ถูกต้อง", 400);
  if (typeof v.question_text !== "string" || !v.question_text.trim() || v.question_text.length > 10000 ||
      (v.passage != null && (typeof v.passage !== "string" || v.passage.length > 20000)) ||
      !Array.isArray(v.choices) || v.choices.length < 2 || v.choices.length > 6 ||
      v.choices.some(choice => typeof choice !== "string" || !choice.trim() || choice.length > 500) ||
      new Set(v.choices).size !== v.choices.length ||
      !Number.isSafeInteger(v.correct_index) || v.correct_index < 0 || v.correct_index >= v.choices.length ||
      typeof v.explanation !== "string" || !v.explanation.trim() || v.explanation.length > 10000 ||
      !["easy", "medium", "hard"].includes(v.difficulty)) {
    return fail("INVALID_QUESTION", "กรุณาตรวจโจทย์ ตัวเลือก เฉลย และระดับความยาก", 422);
  }
  const row = await env.DB.prepare(
    `UPDATE ai_simulation_questions
        SET question_text = ?, passage = ?, choices = ?, correct_index = ?,
            explanation = ?, difficulty = ?, review_status = ?, review_note = ?,
            reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND (SELECT status FROM ai_simulation_batches WHERE id = batch_id) <> 'published'
      RETURNING id, batch_id, review_status`
  ).bind(v.question_text.trim(), v.passage ?? null, JSON.stringify(v.choices),
    v.correct_index, v.explanation.trim(), v.difficulty, status,
    typeof v.review_note === "string" ? v.review_note.slice(0, 2000) : null,
    adminId, Number(questionId)).first();
  return row ? json({ data: { question: row } }) : fail("QUESTION_NOT_FOUND_OR_LOCKED", "ไม่พบข้อสอบหรือชุดนี้เผยแพร่แล้ว", 404);
}

async function approveBatch(env, batchId, adminId) {
  const row = await env.DB.prepare(
    `UPDATE ai_simulation_batches
        SET status = 'approved', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status IN ('draft', 'reviewing')
      RETURNING id, status, requested_count`
  ).bind(adminId, batchId).first();
  return row ? json({ data: { batch: row } }) : fail("BATCH_NOT_READY", "ชุดข้อสอบไม่ครบหรือมีข้อที่ยังไม่ผ่านการอนุมัติ", 409);
}

async function publishBatch(env, batchId) {
  const batch = await env.DB.prepare(
    "SELECT id, status FROM ai_simulation_batches WHERE id = ?"
  ).bind(batchId).first();
  if (!batch) return fail("BATCH_NOT_FOUND", "ไม่พบชุดข้อสอบ", 404);
  if (batch.status !== "approved") return fail("BATCH_NOT_APPROVED", "ต้องอนุมัติชุดข้อสอบก่อนเผยแพร่", 409);
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE ai_simulation_questions
          SET published_at = ?, updated_at = CURRENT_TIMESTAMP
        WHERE batch_id = ? AND review_status = 'approved' AND published_at IS NULL`
    ).bind(now, batchId),
    env.DB.prepare(
      `UPDATE ai_simulation_batches SET status = 'published', published_at = ?
        WHERE id = ? AND status = 'approved'`
    ).bind(now, batchId)
  ]);
  return json({ data: { batch_id: batchId, status: "published", published_at: now } });
}

export async function handleAiSimulationAdmin(request, env, url) {
  if (env.AI_SIMULATION_ADMIN_ENABLED !== "true") return fail("AI_SIMULATION_ADMIN_DISABLED", "AI Simulation Admin ยังไม่เปิดใช้งาน", 404);
  const access = request.method === "GET"
    ? await requireAdmin(request, env)
    : await requireAdmin(request, env);
  if (!access.ok) return access.response;
  if (request.method !== "GET" && !await verifySessionCsrf(request, env, access.session)) {
    return fail("CSRF_INVALID", "คำขอไม่ผ่านการตรวจสอบความปลอดภัย", 403);
  }
  const adminId = access.session.profile_id;
  if (request.method === "GET" && url.pathname === "/api/admin/ai-simulation/catalog") return getCatalog(env);
  if (request.method === "GET" && url.pathname === "/api/admin/ai-simulation/batches") return listBatches(env, url);
  if (request.method === "POST" && url.pathname === "/api/admin/ai-simulation/generate") return generateBatch(request, env, adminId);
  if (request.method === "GET" && url.pathname === "/api/admin/ai-simulation/questions") return listQuestions(env, url);
  const questionMatch = url.pathname.match(/^\/api\/admin\/ai-simulation\/questions\/(\d+)$/);
  if (request.method === "PATCH" && questionMatch) return reviewQuestion(request, env, questionMatch[1], adminId);
  const approveMatch = url.pathname.match(/^\/api\/admin\/ai-simulation\/batches\/([0-9a-f-]{36})\/approve$/i);
  if (request.method === "POST" && approveMatch) return approveBatch(env, approveMatch[1], adminId);
  const publishMatch = url.pathname.match(/^\/api\/admin\/ai-simulation\/batches\/([0-9a-f-]{36})\/publish$/i);
  if (request.method === "POST" && publishMatch) return publishBatch(env, publishMatch[1]);
  return null;
}
