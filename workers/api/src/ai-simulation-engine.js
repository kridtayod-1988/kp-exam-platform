import { getAuthenticatedSession, verifySessionCsrf } from "./auth.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const fail = (code, message, status = 400) => json({ error: code, message }, status);
const DURATION_SECONDS = 10800;
const BLUEPRINT = [
  { group_id: "verbal", count: 25, label: "ความสามารถด้านภาษาไทย" },
  { group_id: "numerical", count: 25, label: "ความสามารถด้านการคิดคำนวณ" },
  { group_id: "english", count: 25, label: "ภาษาอังกฤษ" },
  { group_id: "civil-service", count: 25, label: "ความรู้การเป็นข้าราชการที่ดี" }
];

async function auth(request, env, mutation = false) {
  const session = await getAuthenticatedSession(request, env);
  if (!session) return { error: fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบก่อนทำข้อสอบ", 401) };
  if (mutation && !await verifySessionCsrf(request, env, session)) {
    return { error: fail("CSRF_INVALID", "คำขอไม่ผ่านการตรวจสอบความปลอดภัย", 403) };
  }
  return { session };
}

async function readJson(request) {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 64 * 1024) return { error: "BODY_TOO_LARGE" };
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value)
      ? { value } : { error: "INVALID_JSON" };
  } catch { return { error: "INVALID_JSON" }; }
}

function parseIds(raw) {
  try {
    const ids = JSON.parse(raw);
    return Array.isArray(ids) && ids.length === 100 &&
      ids.every(id => Number.isSafeInteger(id) && id > 0) ? ids : null;
  } catch { return null; }
}

function parseChoices(raw) {
  try { return JSON.parse(raw); } catch { return []; }
}

async function ownedAttempt(env, id, userId) {
  return env.DB.prepare(
    "SELECT * FROM ai_simulation_attempts WHERE id = ? AND user_id = ? LIMIT 1"
  ).bind(id, userId).first();
}

async function getHistory(env, userId, url) {
  const page = Number(url.searchParams.get("page") || 1);
  const limit = Number(url.searchParams.get("limit") || 20);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    return fail("INVALID_PAGINATION", "page ต้องเป็นจำนวนเต็มบวก และ limit ต้องอยู่ระหว่าง 1–50", 400);
  }
  const offset = (page - 1) * limit;
  const [countRow, summary, rows] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS total FROM ai_simulation_attempts WHERE user_id = ?").bind(userId).first(),
    env.DB.prepare(
      `SELECT COUNT(CASE WHEN status IN ('submitted','expired') THEN 1 END) AS completed_count,
              ROUND(AVG(CASE WHEN status IN ('submitted','expired') THEN score END), 2) AS average_score,
              MAX(CASE WHEN status IN ('submitted','expired') THEN score END) AS best_score
         FROM ai_simulation_attempts WHERE user_id = ?`
    ).bind(userId).first(),
    env.DB.prepare(
      `SELECT id, question_count, duration_seconds, status, score, started_at,
              deadline_at, paused_at, remaining_seconds, submitted_at,
              CASE WHEN score IS NOT NULL THEN ROUND(score * 100.0 / question_count, 2) END AS percentage
         FROM ai_simulation_attempts
        WHERE user_id = ? ORDER BY started_at DESC, id DESC LIMIT ? OFFSET ?`
    ).bind(userId, limit, offset).all()
  ]);
  const total = Number(countRow?.total || 0);
  return json({ data: {
    summary: {
      total_attempts: total,
      completed_count: Number(summary?.completed_count || 0),
      average_score: summary?.average_score == null ? null : Number(summary.average_score),
      best_score: summary?.best_score == null ? null : Number(summary.best_score)
    },
    pagination: { page, limit, total, total_pages: Math.ceil(total / limit) },
    attempts: rows.results || []
  } });
}

async function getAvailability(env) {
  const rows = await env.DB.prepare(
    `SELECT q.subject_group_id, sg.name AS subject_group_name, COUNT(DISTINCT q.id) AS question_count
       FROM ai_simulation_questions q
       JOIN ai_simulation_batches b ON b.id = q.batch_id AND b.status = 'published'
       JOIN subject_groups sg ON sg.id = q.subject_group_id AND sg.is_active = 1
      WHERE q.review_status = 'approved' AND q.published_at IS NOT NULL
      GROUP BY q.subject_group_id, sg.name`
  ).all();
  const counts = Object.fromEntries((rows.results || []).map(row => [row.subject_group_id, Number(row.question_count || 0)]));
  const sections = [
    { id: "analytical", name: "ความสามารถในการคิดวิเคราะห์", required: 50, available: (counts.verbal || 0) + (counts.numerical || 0), breakdown: [{ id: "verbal", required: 25, available: counts.verbal || 0 }, { id: "numerical", required: 25, available: counts.numerical || 0 }] },
    { id: "english", name: "ภาษาอังกฤษ", required: 25, available: counts.english || 0 },
    { id: "civil-service", name: "ความรู้และลักษณะการเป็นข้าราชการที่ดี", required: 25, available: counts["civil-service"] || 0 }
  ];
  const ready = sections.every(section => section.available >= section.required) &&
    sections[0].breakdown.every(section => section.available >= section.required);
  return json({ data: { ready, question_count: 100, duration_seconds: DURATION_SECONDS, sections } });
}

async function startAttempt(request, env, userId) {
  const existing = await env.DB.prepare(
    "SELECT id FROM ai_simulation_attempts WHERE user_id = ? AND status IN ('in_progress','paused') LIMIT 1"
  ).bind(userId).first();
  if (existing) return fail("ACTIVE_SIMULATION_EXISTS", "มีสนามจำลองที่ยังทำไม่เสร็จ กรุณาทำต่อหรือส่งข้อสอบก่อน", 409);

  const ids = [];
  for (const section of BLUEPRINT) {
    const rows = await env.DB.prepare(
      `SELECT q.id
         FROM ai_simulation_questions q
         JOIN ai_simulation_batches b ON b.id = q.batch_id AND b.status = 'published'
        WHERE q.subject_group_id = ?
          AND q.review_status = 'approved' AND q.published_at IS NOT NULL
        ORDER BY RANDOM()
        LIMIT ?`
    ).bind(section.group_id, section.count).all();
    const selected = rows.results || [];
    if (selected.length < section.count) {
      return fail("AI_SIMULATION_POOL_INSUFFICIENT",
        "หมวด " + section.label + " มีข้อสอบ AI ที่อนุมัติและเผยแพร่แล้ว " +
        selected.length + "/" + section.count + " ข้อ ยังไม่เพียงพอ", 422);
    }
    ids.push(...selected.map(row => Number(row.id)));
  }
  if (new Set(ids).size !== 100) return fail("AI_SIMULATION_DUPLICATE_QUESTION", "พบข้อสอบซ้ำในชุดจำลอง กรุณาลองใหม่", 500);

  const attemptId = crypto.randomUUID();
  const blueprint = {
    total: 100,
    duration_seconds: DURATION_SECONDS,
    allocation: [
      { subject: "analytical", count: 50, groups: ["verbal", "numerical"] },
      { subject: "english", count: 25, groups: ["english"] },
      { subject: "good-civil-servant", count: 25, groups: ["civil-service"] }
    ]
  };
  await env.DB.prepare(
    `INSERT INTO ai_simulation_attempts
      (id, user_id, blueprint_json, question_ids_json, question_count,
       duration_seconds, status, started_at, deadline_at)
     VALUES (?, ?, ?, ?, 100, 10800, 'in_progress', CURRENT_TIMESTAMP,
             datetime('now', '+10800 seconds'))`
  ).bind(attemptId, userId, JSON.stringify(blueprint), JSON.stringify(ids)).run();

  return loadAttempt(env, attemptId, userId, false, 201);
}

async function loadAttempt(env, attemptId, userId, includeResult = false, statusCode = 200) {
  const attempt = await ownedAttempt(env, attemptId, userId);
  if (!attempt) return fail("SIMULATION_NOT_FOUND", "ไม่พบสนามจำลองนี้", 404);
  const ids = parseIds(attempt.question_ids_json);
  if (!ids) return fail("SIMULATION_SNAPSHOT_INVALID", "ข้อมูลชุดข้อสอบไม่ถูกต้อง", 500);
  const rows = await env.DB.prepare(
    `SELECT q.id, q.question_text, q.passage, q.choices, q.difficulty,
            q.correct_index, q.explanation, q.subject_group_id,
            sg.name AS subject_group_name, sc.name AS subject_name,
            a.selected_index, CAST(selected.key AS INTEGER) AS position
       FROM json_each(?) selected
       JOIN ai_simulation_questions q ON q.id = CAST(selected.value AS INTEGER)
       JOIN subject_groups sg ON sg.id = q.subject_group_id
       LEFT JOIN subcategories sc ON sc.id = q.subcategory_id
       LEFT JOIN ai_simulation_answers a
         ON a.attempt_id = ? AND a.question_id = q.id
      ORDER BY CAST(selected.key AS INTEGER)`
  ).bind(attempt.question_ids_json, attemptId).all();
  const questions = (rows.results || []).map(row => {
    const question = {
      id: row.id,
      question_text: row.question_text,
      passage: row.passage ?? null,
      choices: parseChoices(row.choices),
      difficulty: row.difficulty,
      subject_group_id: row.subject_group_id,
      subject_group_name: row.subject_group_name,
      subject_name: row.subject_name ?? null,
      selected_index: row.selected_index ?? null
    };
    if (includeResult || ["submitted", "expired"].includes(attempt.status)) {
      question.correct_index = row.correct_index;
      question.explanation = row.explanation;
    }
    return question;
  });
  if (questions.length !== 100) return fail("SIMULATION_QUESTION_MISSING", "ข้อสอบในสนามจำลองไม่ครบ 100 ข้อ", 409);
  return json({ data: {
    attempt: {
      id: attempt.id, question_count: 100, duration_seconds: DURATION_SECONDS,
      status: attempt.status, started_at: attempt.started_at,
      deadline_at: attempt.deadline_at, paused_at: attempt.paused_at,
      remaining_seconds: attempt.remaining_seconds, submitted_at: attempt.submitted_at,
      score: attempt.score
    },
    questions
  } }, statusCode);
}

async function getAttempt(env, id, userId) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("INVALID_ATTEMPT_ID", "รหัสสนามจำลองไม่ถูกต้อง", 400);
  const attempt = await ownedAttempt(env, id, userId);
  if (!attempt) return fail("SIMULATION_NOT_FOUND", "ไม่พบสนามจำลองนี้", 404);
  if (attempt.status === "in_progress" && attempt.deadline_at) {
    const scoreRow = await env.DB.prepare(
      `SELECT COUNT(*) AS score
         FROM ai_simulation_answers a
         JOIN ai_simulation_questions q ON q.id = a.question_id
        WHERE a.attempt_id = ? AND a.selected_index = q.correct_index`
    ).bind(id).first();
    const expired = await env.DB.prepare(
      `UPDATE ai_simulation_attempts
          SET status = 'expired', score = ?, submitted_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ? AND status = 'in_progress'
          AND datetime(deadline_at) <= datetime('now') RETURNING id`
    ).bind(Number(scoreRow?.score || 0), id, userId).first();
    if (expired) return loadAttempt(env, id, userId);
  }
  return loadAttempt(env, id, userId);
}

async function saveAnswers(request, env, id, userId) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("INVALID_ATTEMPT_ID", "รหัสสนามจำลองไม่ถูกต้อง", 400);
  const attempt = await ownedAttempt(env, id, userId);
  if (!attempt) return fail("SIMULATION_NOT_FOUND", "ไม่พบสนามจำลองนี้", 404);
  if (attempt.status !== "in_progress") return fail("SIMULATION_NOT_ACTIVE", "สนามจำลองไม่ได้อยู่ในสถานะรับคำตอบ", 409);
  const parsed = await readJson(request);
  if (parsed.error) return fail(parsed.error, "ข้อมูลคำตอบไม่ถูกต้อง", parsed.error === "BODY_TOO_LARGE" ? 413 : 400);
  const answers = parsed.value.answers;
  if (!Array.isArray(answers) || answers.length > 100) return fail("INVALID_ANSWERS", "รูปแบบคำตอบไม่ถูกต้อง", 400);
  const ids = new Set(parseIds(attempt.question_ids_json) || []);
  const seen = new Set();
  for (const a of answers) {
    if (!a || !Number.isSafeInteger(a.question_id) || !Number.isSafeInteger(a.selected_index) ||
        a.selected_index < 0 || !ids.has(a.question_id) || seen.has(a.question_id)) {
      return fail("INVALID_ANSWERS", "พบคำตอบซ้ำหรือข้อสอบไม่อยู่ในชุดนี้", 400);
    }
    seen.add(a.question_id);
  }
  const placeholders = answers.map(() => "?").join(",");
  if (answers.length) {
    const questionRows = await env.DB.prepare(
      `SELECT id, json_array_length(choices) AS choice_count
         FROM ai_simulation_questions WHERE id IN (${placeholders})`
    ).bind(...answers.map(a => a.question_id)).all();
    const choicesById = new Map((questionRows.results || []).map(row => [row.id, row.choice_count]));
    if (choicesById.size !== answers.length ||
        answers.some(a => a.selected_index >= choicesById.get(a.question_id))) {
      return fail("ANSWER_OUT_OF_RANGE", "ตัวเลือกคำตอบไม่ถูกต้อง", 400);
    }
  }
  const statements = answers.map(a => env.DB.prepare(
    `INSERT INTO ai_simulation_answers (attempt_id, question_id, selected_index)
      SELECT ?, ?, ? WHERE EXISTS (
        SELECT 1 FROM ai_simulation_attempts
         WHERE id = ? AND user_id = ? AND status = 'in_progress'
           AND datetime(deadline_at) > datetime('now')
      )
      ON CONFLICT(attempt_id, question_id) DO UPDATE SET
        selected_index = excluded.selected_index, answered_at = CURRENT_TIMESTAMP`
  ).bind(id, a.question_id, a.selected_index, id, userId));
  if (statements.length) await env.DB.batch(statements);
  const latest = await ownedAttempt(env, id, userId);
  if (latest.status !== "in_progress" || (latest.deadline_at && new Date(latest.deadline_at.replace(" ", "T") + "Z") <= new Date())) {
    return fail("SIMULATION_NOT_ACTIVE", "หมดเวลาหรือสนามจำลองถูกปิดรับคำตอบแล้ว", 409);
  }
  return json({ data: { attempt_id: id, saved_count: answers.length } });
}

async function pauseAttempt(env, id, userId) {
  const row = await env.DB.prepare(
    `UPDATE ai_simulation_attempts
        SET status = 'paused', paused_at = CURRENT_TIMESTAMP,
            remaining_seconds = MAX(0, CAST((julianday(deadline_at) - julianday('now')) * 86400 AS INTEGER))
      WHERE id = ? AND user_id = ? AND status = 'in_progress'
        AND datetime(deadline_at) > datetime('now')
      RETURNING id, remaining_seconds, paused_at`
  ).bind(id, userId).first();
  return row ? json({ data: { attempt: row } }) : fail("SIMULATION_NOT_PAUSABLE", "สนามจำลองหมดเวลาหรือไม่ได้อยู่ในสถานะที่พักได้", 409);
}

async function resumeAttempt(env, id, userId) {
  const row = await env.DB.prepare(
    `UPDATE ai_simulation_attempts
        SET status = 'in_progress', deadline_at = datetime('now', '+' || remaining_seconds || ' seconds'),
            paused_at = NULL, remaining_seconds = NULL
      WHERE id = ? AND user_id = ? AND status = 'paused'
        AND remaining_seconds IS NOT NULL AND remaining_seconds > 0
      RETURNING id, deadline_at`
  ).bind(id, userId).first();
  return row ? json({ data: { attempt: row } }) : fail("SIMULATION_NOT_RESUMABLE", "ไม่สามารถกลับมาทำสนามจำลองนี้ได้", 409);
}

async function submitAttempt(env, id, userId) {
  const attempt = await ownedAttempt(env, id, userId);
  if (!attempt) return fail("SIMULATION_NOT_FOUND", "ไม่พบสนามจำลองนี้", 404);
  if (["submitted", "expired"].includes(attempt.status)) return loadAttempt(env, id, userId, true);
  if (attempt.status !== "in_progress") return fail("SIMULATION_NOT_ACTIVE", "กรุณากลับเข้าสู่สนามจำลองก่อนส่งคำตอบ", 409);
  const scoreRow = await env.DB.prepare(
    `SELECT COUNT(*) AS score
       FROM ai_simulation_answers a
       JOIN ai_simulation_questions q ON q.id = a.question_id
      WHERE a.attempt_id = ? AND a.selected_index = q.correct_index`
  ).bind(id).first();
  const score = Number(scoreRow?.score || 0);
  const submitted = await env.DB.prepare(
    `UPDATE ai_simulation_attempts
        SET status = CASE WHEN datetime(deadline_at) <= datetime('now') THEN 'expired' ELSE 'submitted' END,
            score = ?, submitted_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ? AND status = 'in_progress'
      RETURNING status`
  ).bind(score, id, userId).first();
  if (!submitted) return fail("SIMULATION_SUBMIT_CONFLICT", "สนามจำลองเปลี่ยนสถานะแล้ว กรุณาโหลดใหม่", 409);
  return loadAttempt(env, id, userId, true);
}

export async function handleAiSimulationEngine(request, env, url) {
  if (env.AI_SIMULATION_ENGINE_ENABLED !== "true" || env.AUTH_ENABLED !== "true") {
    return fail("AI_SIMULATION_NOT_ENABLED", "สนามจำลอง AI ยังไม่เปิดใช้งาน", 404);
  }
  try {
    if (request.method === "GET" && url.pathname === "/api/ai-simulations/availability") {
      return getAvailability(env);
    }
    if (request.method === "GET" && url.pathname === "/api/ai-simulations/history") {
      const access = await auth(request, env);
      if (access.error) return access.error;
      return getHistory(env, access.session.profile_id, url);
    }
    if (request.method === "GET" && url.pathname === "/api/ai-simulations/active") {
      const access = await auth(request, env);
      if (access.error) return access.error;
      const active = await env.DB.prepare(
        "SELECT id FROM ai_simulation_attempts WHERE user_id = ? AND status IN ('in_progress','paused') ORDER BY started_at DESC LIMIT 1"
      ).bind(access.session.profile_id).first();
      if (!active) return fail("ACTIVE_SIMULATION_NOT_FOUND", "ยังไม่มีสนามจำลองที่ทำค้างไว้", 404);
      return getAttempt(env, active.id, access.session.profile_id);
    }
    if (request.method === "POST" && url.pathname === "/api/ai-simulations") {
      const access = await auth(request, env, true);
      if (access.error) return access.error;
      return startAttempt(request, env, access.session.profile_id);
    }
    const match = url.pathname.match(/^\/api\/ai-simulations\/([0-9a-f-]{36})(?:\/(answers|pause|resume|submit))?$/i);
    if (!match) return null;
    const id = match[1];
    const action = match[2] || null;
    if (request.method === "GET" && !action) {
      const access = await auth(request, env);
      if (access.error) return access.error;
      return getAttempt(env, id, access.session.profile_id);
    }
    const access = await auth(request, env, true);
    if (access.error) return access.error;
    const userId = access.session.profile_id;
    if (request.method === "PATCH" && action === "answers") return saveAnswers(request, env, id, userId);
    if (request.method === "PATCH" && action === "pause") return pauseAttempt(env, id, userId);
    if (request.method === "POST" && action === "resume") return resumeAttempt(env, id, userId);
    if (request.method === "POST" && action === "submit") return submitAttempt(env, id, userId);
    return fail("METHOD_NOT_ALLOWED", "ไม่รองรับวิธีเรียก API นี้", 405);
  } catch {
    return fail("INTERNAL_ERROR", "เกิดข้อผิดพลาดในการประมวลผลสนามจำลอง AI", 500);
  }
}
