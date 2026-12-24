import { getAuthenticatedSession, verifySessionCsrf } from "./auth.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const fail = (code, message, status) => json({ error: code, message }, status);
const MAX_BODY_BYTES = 64 * 1024;
const SET_ID = /^[a-z0-9][a-z0-9-]{2,127}$/;
const ATTEMPT_ID = /^[0-9a-f-]{36}$/i;

async function readJson(request) {
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > MAX_BODY_BYTES) return { error: "BODY_TOO_LARGE" };
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return { error: "BODY_TOO_LARGE" };
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value)
      ? { value }
      : { error: "INVALID_JSON" };
  } catch {
    return { error: "INVALID_JSON" };
  }
}

async function getSession(request, env) {
  const session = await getAuthenticatedSession(request, env);
  return session ? { session } : { response: fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบก่อนใช้งานคลังข้อสอบ", 401) };
}

async function mutationSession(request, env) {
  const auth = await getSession(request, env);
  if (auth.response) return auth;
  if (!await verifySessionCsrf(request, env, auth.session)) {
    return { response: fail("CSRF_INVALID", "คำขอไม่ผ่านการตรวจสอบความปลอดภัย กรุณาโหลดหน้าเว็บใหม่", 403) };
  }
  return auth;
}

function parseChoices(value) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function listSets(env) {
  const result = await env.DB.prepare(
    `SELECT ps.id, ps.set_key, ps.title, ps.description,
            ps.default_question_count, ps.time_limit_seconds,
            b.id AS blueprint_id, b.title AS blueprint_title,
            b.total_questions, b.duration_seconds, b.version
       FROM practice_exam_sets ps
       JOIN exam_blueprints b ON b.id = ps.blueprint_id
      WHERE ps.status = 'published' AND ps.is_active = 1
        AND b.status = 'active'
      ORDER BY ps.title`
  ).all();
  return json({ data: { sets: result.results || [] } });
}

async function getSetCatalog(env, setId) {
  if (!SET_ID.test(setId)) return fail("INVALID_SET_ID", "รหัสชุดฝึกไม่ถูกต้อง", 400);
  const set = await env.DB.prepare(
    `SELECT ps.id, ps.title, ps.description, ps.default_question_count,
            ps.time_limit_seconds, b.id AS blueprint_id, b.title AS blueprint_title,
            b.total_questions, b.duration_seconds, b.version
       FROM practice_exam_sets ps
       JOIN exam_blueprints b ON b.id = ps.blueprint_id
      WHERE ps.id = ? AND ps.status = 'published' AND ps.is_active = 1
        AND b.status = 'active' LIMIT 1`
  ).bind(setId).first();
  if (!set) return fail("PRACTICE_SET_NOT_FOUND", "ไม่พบชุดฝึกที่เปิดใช้งาน", 404);

  const topics = await env.DB.prepare(
    `SELECT s.section_code, s.title AS section_title, s.sort_order AS section_order,
            s.question_count AS section_question_count, s.pass_percent,
            t.id AS topic_id, t.title AS topic_title, t.sort_order AS topic_order,
            t.question_count AS target_count,
            COUNT(pq.id) AS eligible_count
       FROM exam_blueprint_sections s
       JOIN exam_blueprint_topics t ON t.section_id = s.id
       LEFT JOIN practice_question_blueprint_mappings m
         ON m.topic_id = t.id AND m.status = 'approved'
       LEFT JOIN practice_questions pq
         ON pq.id = m.practice_question_id
        AND pq.practice_exam_set_id = ?
        AND pq.is_active = 1
        AND pq.quality_status IN ('ready','corrected')
        AND pq.selection_status = 'available'
      WHERE s.blueprint_id = ?
      GROUP BY s.id, t.id
      ORDER BY s.sort_order, t.sort_order`
  ).bind(setId, set.blueprint_id).all();
  return json({ data: { set, topics: topics.results || [] } });
}

function allocateTopicCounts(topics, requestedCount, blueprintTotal) {
  const allocations = topics.map(topic => {
    const exact = requestedCount * Number(topic.target_count) / blueprintTotal;
    return { topic, count: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });
  let remaining = requestedCount - allocations.reduce((sum, item) => sum + item.count, 0);
  allocations.sort((a, b) => b.remainder - a.remainder || Number(a.topic.topic_order) - Number(b.topic.topic_order));
  for (let i = 0; i < remaining; i += 1) allocations[i].count += 1;
  return allocations.sort((a, b) =>
    Number(a.topic.section_order) - Number(b.topic.section_order) ||
    Number(a.topic.topic_order) - Number(b.topic.topic_order)
  );
}

async function startPracticeAttempt(request, env, profileId) {
  const parsed = await readJson(request);
  if (parsed.error) return fail(parsed.error, "ข้อมูลคำขอไม่ถูกต้อง", parsed.error === "BODY_TOO_LARGE" ? 413 : 400);
  const { practice_exam_set_id: setId, question_count: questionCount, mode } = parsed.value;
  if (typeof setId !== "string" || !SET_ID.test(setId)) return fail("INVALID_SET_ID", "รหัสชุดฝึกไม่ถูกต้อง", 400);
  if (![10, 25, 50, 100].includes(questionCount)) return fail("INVALID_QUESTION_COUNT", "จำนวนข้อสอบต้องเป็น 10, 25, 50 หรือ 100 ข้อ", 400);
  const expectedMode = questionCount === 100 ? "full_simulation" : "practice";
  if (mode != null && mode !== expectedMode) return fail("INVALID_EXAM_MODE", "รูปแบบการสอบไม่สอดคล้องกับจำนวนข้อ", 400);

  const set = await env.DB.prepare(
    `SELECT ps.id, ps.blueprint_id, ps.time_limit_seconds,
            b.title AS blueprint_title, b.total_questions, b.duration_seconds, b.version
       FROM practice_exam_sets ps
       JOIN exam_blueprints b ON b.id = ps.blueprint_id
      WHERE ps.id = ? AND ps.status = 'published' AND ps.is_active = 1
        AND b.status = 'active' LIMIT 1`
  ).bind(setId).first();
  if (!set) return fail("PRACTICE_SET_NOT_FOUND", "ชุดฝึกหรือ Blueprint ยังไม่เปิดใช้งาน", 404);

  const blueprintRows = await env.DB.prepare(
    `SELECT s.section_code, s.title AS section_title, s.sort_order AS section_order,
            s.question_count AS section_question_count, s.pass_percent,
            t.id AS topic_id, t.title AS topic_title, t.sort_order AS topic_order,
            t.question_count AS target_count
       FROM exam_blueprint_sections s
       JOIN exam_blueprint_topics t ON t.section_id = s.id
      WHERE s.blueprint_id = ?
      ORDER BY s.sort_order, t.sort_order`
  ).bind(set.blueprint_id).all();
  const topics = blueprintRows.results || [];
  const blueprintTotal = Number(set.total_questions);
  if (!topics.length || topics.reduce((sum, topic) => sum + Number(topic.target_count), 0) !== blueprintTotal) {
    return fail("BLUEPRINT_INVALID", "โครงสร้าง Blueprint ไม่ครบหรือจำนวนข้อไม่ตรงกัน", 409);
  }

  const allocations = allocateTopicCounts(topics, questionCount, blueprintTotal);
  const eligible = await env.DB.prepare(
    `SELECT pq.id, pq.question_text, pq.passage, pq.choices, pq.correct_index,
            pq.explanation, pq.difficulty, pq.subcategory_id, pq.source_question_ref,
            m.topic_id, t.title AS topic_title, t.sort_order AS topic_order,
            s.section_code, s.title AS section_title, s.sort_order AS section_order,
            s.pass_percent
       FROM practice_questions pq
       JOIN practice_question_blueprint_mappings m
         ON m.practice_question_id = pq.id AND m.status = 'approved'
       JOIN exam_blueprint_topics t ON t.id = m.topic_id
       JOIN exam_blueprint_sections s ON s.id = t.section_id
      WHERE pq.practice_exam_set_id = ?
        AND pq.is_active = 1
        AND pq.quality_status IN ('ready','corrected')
        AND pq.selection_status = 'available'
        AND s.blueprint_id = ?
      ORDER BY s.sort_order, t.sort_order, RANDOM()`
  ).bind(setId, set.blueprint_id).all();
  const byTopic = new Map();
  for (const row of eligible.results || []) {
    if (!byTopic.has(row.topic_id)) byTopic.set(row.topic_id, []);
    byTopic.get(row.topic_id).push(row);
  }

  const selected = [];
  const deficits = [];
  for (const allocation of allocations) {
    if (!allocation.count) continue;
    const candidates = byTopic.get(allocation.topic.topic_id) || [];
    if (candidates.length < allocation.count) {
      deficits.push({
        topic_id: allocation.topic.topic_id,
        topic_title: allocation.topic.topic_title,
        required: allocation.count,
        available: candidates.length
      });
      continue;
    }
    selected.push(...candidates.slice(0, allocation.count));
  }
  if (deficits.length) {
    return json({
      error: "INSUFFICIENT_APPROVED_QUESTIONS",
      message: "ข้อสอบที่ผ่านการอนุมัติในบางหัวข้อยังไม่เพียงพอ ระบบไม่ได้ดึงข้อสำรองหรือข้อที่รอตรวจมาใช้",
      deficits
    }, 422);
  }
  if (selected.length !== questionCount) return fail("QUESTION_SELECTION_FAILED", "ไม่สามารถจัดชุดข้อสอบได้ครบตามจำนวน", 409);

  const attemptId = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  const timeLimit = Number(set.time_limit_seconds || set.duration_seconds || 0) || null;
  const blueprintSnapshot = {
    id: set.blueprint_id,
    title: set.blueprint_title,
    version: Number(set.version),
    total_questions: blueprintTotal,
    sections: topics.reduce((sections, topic) => {
      let section = sections.find(item => item.section_code === topic.section_code);
      if (!section) {
        section = {
          section_code: topic.section_code,
          title: topic.section_title,
          sort_order: Number(topic.section_order),
          pass_percent: Number(topic.pass_percent),
          question_count: Number(topic.section_question_count),
          topics: []
        };
        sections.push(section);
      }
      section.topics.push({
        id: topic.topic_id,
        title: topic.topic_title,
        sort_order: Number(topic.topic_order),
        question_count: Number(topic.target_count)
      });
      return sections;
    }, [])
  };

  const statements = [env.DB.prepare(
    `INSERT INTO practice_attempts
       (id, user_id, practice_exam_set_id, blueprint_id, blueprint_version,
        blueprint_snapshot_json, question_count, mode, status, time_limit_seconds)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'in_progress', ?)`
  ).bind(
    attemptId, profileId, setId, set.blueprint_id, Number(set.version),
    JSON.stringify(blueprintSnapshot), questionCount, expectedMode, timeLimit
  )];

  let position = 0;
  const topicPositions = new Map();
  for (const row of selected) {
    position += 1;
    const topicPosition = (topicPositions.get(row.topic_id) || 0) + 1;
    topicPositions.set(row.topic_id, topicPosition);
    statements.push(env.DB.prepare(
      `INSERT INTO practice_attempt_items
         (attempt_id, source_type, practice_question_id, position,
          section_code, section_title_snapshot, section_sort_order,
          topic_id, topic_title_snapshot, topic_sort_order, topic_position,
          question_text_snapshot, passage_content_snapshot, choices_snapshot,
          correct_index_snapshot, explanation_snapshot, difficulty_snapshot,
          subcategory_id_snapshot, subject_name_snapshot, source_ref_snapshot)
       VALUES (?, 'practice', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      attemptId, row.id, position, row.section_code, row.section_title,
      Number(row.section_order), row.topic_id, row.topic_title,
      Number(row.topic_order), topicPosition, row.question_text,
      row.passage ?? null, row.choices, Number(row.correct_index),
      row.explanation ?? null, row.difficulty ?? null,
      row.subcategory_id ?? null, null, row.source_question_ref ?? null
    ));
  }
  await env.DB.batch(statements);
  const items = await env.DB.prepare(
    `SELECT id, position, section_code, section_title_snapshot,
            topic_id, topic_title_snapshot, question_text_snapshot,
            passage_content_snapshot, choices_snapshot, difficulty_snapshot
       FROM practice_attempt_items
      WHERE attempt_id = ? ORDER BY position`
  ).bind(attemptId).all();
  return json({
    data: {
      attempt: {
        id: attemptId,
        practice_exam_set_id: setId,
        blueprint_id: set.blueprint_id,
        question_count: questionCount,
        mode: expectedMode,
        status: "in_progress",
        started_at: startedAt,
        time_limit_seconds: timeLimit
      },
      questions: (items.results || []).map(item => ({
        id: item.id,
        position: item.position,
        section_code: item.section_code,
        section_title: item.section_title_snapshot,
        topic_id: item.topic_id,
        topic_title: item.topic_title_snapshot,
        question_text: item.question_text_snapshot,
        passage: item.passage_content_snapshot ?? null,
        choices: parseChoices(item.choices_snapshot),
        difficulty: item.difficulty_snapshot ?? null
      }))
    }
  }, 201);
}

async function loadOwnedAttempt(env, attemptId, profileId) {
  return env.DB.prepare(
    `SELECT id, user_id, practice_exam_set_id, blueprint_id,
            blueprint_version, blueprint_snapshot_json, question_count,
            mode, status, started_at, submitted_at, time_limit_seconds,
            score, section_scores_json, passed
       FROM practice_attempts WHERE id = ? AND user_id = ? LIMIT 1`
  ).bind(attemptId, profileId).first();
}

async function getAttempt(request, env, attemptId, profileId) {
  if (!ATTEMPT_ID.test(attemptId)) return fail("INVALID_ATTEMPT_ID", "รหัสการสอบไม่ถูกต้อง", 400);
  const attempt = await loadOwnedAttempt(env, attemptId, profileId);
  if (!attempt) return fail("ATTEMPT_NOT_FOUND", "ไม่พบการสอบนี้", 404);
  if (attempt.status !== "in_progress" && attempt.status !== "paused") {
    return fail("ATTEMPT_NOT_ACTIVE", "การสอบนี้ไม่ได้อยู่ในสถานะทำข้อสอบ", 409);
  }
  const rows = await env.DB.prepare(
    `SELECT i.id, i.position, i.section_code, i.section_title_snapshot,
            i.topic_id, i.topic_title_snapshot, i.question_text_snapshot,
            i.passage_content_snapshot, i.choices_snapshot, i.difficulty_snapshot,
            a.selected_index
       FROM practice_attempt_items i
       LEFT JOIN practice_attempt_answers a ON a.attempt_item_id = i.id
      WHERE i.attempt_id = ? ORDER BY i.position`
  ).bind(attemptId).all();
  return json({ data: {
    attempt: { id: attempt.id, status: attempt.status, question_count: attempt.question_count, started_at: attempt.started_at },
    questions: (rows.results || []).map(row => ({
      id: row.id, position: row.position, section_code: row.section_code,
      section_title: row.section_title_snapshot, topic_id: row.topic_id,
      topic_title: row.topic_title_snapshot, question_text: row.question_text_snapshot,
      passage: row.passage_content_snapshot ?? null, choices: parseChoices(row.choices_snapshot),
      difficulty: row.difficulty_snapshot ?? null, selected_index: row.selected_index ?? null
    }))
  }});
}

async function saveAnswers(request, env, attemptId, profileId) {
  if (!ATTEMPT_ID.test(attemptId)) return fail("INVALID_ATTEMPT_ID", "รหัสการสอบไม่ถูกต้อง", 400);
  const attempt = await loadOwnedAttempt(env, attemptId, profileId);
  if (!attempt) return fail("ATTEMPT_NOT_FOUND", "ไม่พบการสอบนี้", 404);
  if (attempt.status !== "in_progress") return fail("ATTEMPT_NOT_ACTIVE", "การสอบนี้ไม่รับคำตอบเพิ่มเติม", 409);
  const parsed = await readJson(request);
  if (parsed.error) return fail(parsed.error, "ข้อมูลคำตอบไม่ถูกต้อง", parsed.error === "BODY_TOO_LARGE" ? 413 : 400);
  const answers = parsed.value.answers;
  if (!Array.isArray(answers) || answers.length < 1 || answers.length > attempt.question_count) {
    return fail("INVALID_ANSWERS", "รูปแบบคำตอบไม่ถูกต้อง", 400);
  }
  const ids = answers.map(answer => answer?.attempt_item_id);
  if (ids.some(id => !Number.isSafeInteger(id) || id <= 0) || new Set(ids).size !== ids.length) {
    return fail("INVALID_ANSWERS", "พบรหัสข้อสอบซ้ำหรือไม่ถูกต้อง", 400);
  }
  const placeholders = ids.map(() => "?").join(",");
  const items = await env.DB.prepare(
    `SELECT id, json_array_length(choices_snapshot) AS choice_count
       FROM practice_attempt_items
      WHERE attempt_id = ? AND id IN (${placeholders})`
  ).bind(attemptId, ...ids).all();
  const itemMap = new Map((items.results || []).map(item => [item.id, Number(item.choice_count)]));
  if (itemMap.size !== ids.length) return fail("ANSWER_NOT_IN_ATTEMPT", "พบข้อสอบที่ไม่อยู่ในชุดนี้", 400);
  const statements = [];
  for (const answer of answers) {
    if (!Number.isSafeInteger(answer.selected_index) || answer.selected_index < 0 ||
        answer.selected_index >= itemMap.get(answer.attempt_item_id)) {
      return fail("ANSWER_OUT_OF_RANGE", "ตัวเลือกคำตอบไม่ถูกต้อง", 400);
    }
    statements.push(env.DB.prepare(
      `INSERT INTO practice_attempt_answers (attempt_item_id, selected_index)
       SELECT ?, ? WHERE EXISTS (
         SELECT 1 FROM practice_attempt_items i
         JOIN practice_attempts a ON a.id = i.attempt_id
         WHERE i.id = ? AND a.user_id = ? AND a.status = 'in_progress'
       )
       ON CONFLICT(attempt_item_id) DO UPDATE SET
         selected_index = excluded.selected_index, answered_at = CURRENT_TIMESTAMP`
    ).bind(answer.attempt_item_id, answer.selected_index, answer.attempt_item_id, profileId));
  }
  await env.DB.batch(statements);
  return json({ data: { saved_count: answers.length } });
}

async function loadPracticeResult(env, attempt) {
  const rows = await env.DB.prepare(
    `SELECT i.id, i.position, i.section_code, i.section_title_snapshot,
            i.topic_id, i.topic_title_snapshot, i.question_text_snapshot,
            i.passage_content_snapshot, i.choices_snapshot,
            i.correct_index_snapshot, i.explanation_snapshot,
            a.selected_index
       FROM practice_attempt_items i
       LEFT JOIN practice_attempt_answers a ON a.attempt_item_id = i.id
      WHERE i.attempt_id = ? ORDER BY i.position`
  ).bind(attempt.id).all();
  const questions = (rows.results || []).map(row => ({
    id: row.id, position: row.position, section_code: row.section_code,
    section_title: row.section_title_snapshot, topic_id: row.topic_id,
    topic_title: row.topic_title_snapshot, question_text: row.question_text_snapshot,
    passage: row.passage_content_snapshot ?? null, choices: parseChoices(row.choices_snapshot),
    selected_index: row.selected_index ?? null, correct_index: row.correct_index_snapshot,
    is_correct: row.selected_index != null && Number(row.selected_index) === Number(row.correct_index_snapshot),
    explanation: row.explanation_snapshot ?? null
  }));
  let sectionScores = [];
  try { sectionScores = JSON.parse(attempt.section_scores_json || "[]"); } catch { sectionScores = []; }
  return {
    attempt_id: attempt.id, status: attempt.status, score: Number(attempt.score || 0),
    total: Number(attempt.question_count),
    percentage: attempt.question_count ? Math.round(Number(attempt.score || 0) / Number(attempt.question_count) * 10000) / 100 : 0,
    passed: attempt.passed === 1, section_scores: sectionScores,
    started_at: attempt.started_at, submitted_at: attempt.submitted_at, questions
  };
}

export function calculatePracticeScore(snapshot, rows) {
  if (!snapshot || !Array.isArray(snapshot.sections) || !snapshot.sections.length) {
    throw new Error("BLUEPRINT_SNAPSHOT_INVALID");
  }
  const sections = new Map(snapshot.sections.map(section => [section.section_code, {
    section_code: section.section_code,
    section_title: section.title,
    total: 0,
    correct: 0,
    pass_percent: Number(section.pass_percent)
  }]));
  let score = 0;
  for (const row of rows) {
    const section = sections.get(row.section_code);
    if (!section) throw new Error("ATTEMPT_SECTION_NOT_IN_SNAPSHOT");
    section.total += 1;
    if (row.selected_index != null && Number(row.selected_index) === Number(row.correct_index_snapshot)) {
      section.correct += 1;
      score += 1;
    }
  }
  const sectionScores = [...sections.values()].map(section => ({
    ...section,
    percentage: section.total ? Math.round(section.correct / section.total * 10000) / 100 : 0,
    passed: section.total > 0 && section.correct / section.total * 100 >= section.pass_percent
  }));
  return {
    score,
    total: rows.length,
    passed: rows.length > 0 && sectionScores.every(section => section.passed),
    section_scores: sectionScores
  };
}

async function submitAttempt(request, env, attemptId, profileId) {
  if (!ATTEMPT_ID.test(attemptId)) return fail("INVALID_ATTEMPT_ID", "รหัสการสอบไม่ถูกต้อง", 400);
  const attempt = await loadOwnedAttempt(env, attemptId, profileId);
  if (!attempt) return fail("ATTEMPT_NOT_FOUND", "ไม่พบการสอบนี้", 404);
  if (attempt.status === "submitted") return json({ data: { result: await loadPracticeResult(env, attempt) } });
  if (attempt.status !== "in_progress") return fail("ATTEMPT_NOT_ACTIVE", "การสอบนี้ไม่สามารถส่งคำตอบได้", 409);

  let blueprintSnapshot;
  try {
    blueprintSnapshot = JSON.parse(attempt.blueprint_snapshot_json || "{}");
  } catch {
    return fail("BLUEPRINT_SNAPSHOT_INVALID", "ข้อมูล Blueprint Snapshot ไม่ถูกต้อง", 409);
  }
  const rows = await env.DB.prepare(
    `SELECT i.id, i.section_code, i.correct_index_snapshot, a.selected_index
       FROM practice_attempt_items i
       LEFT JOIN practice_attempt_answers a ON a.attempt_item_id = i.id
      WHERE i.attempt_id = ? ORDER BY i.position`
  ).bind(attemptId).all();
  if (rows.results?.length !== Number(attempt.question_count)) {
    return fail("ATTEMPT_SNAPSHOT_INVALID", "จำนวนข้อสอบใน Snapshot ไม่ตรงกับ Attempt", 409);
  }

  let result;
  try {
    result = calculatePracticeScore(blueprintSnapshot, rows.results || []);
  } catch {
    return fail("BLUEPRINT_SNAPSHOT_INVALID", "ข้อมูล Blueprint Snapshot ไม่สอดคล้องกับข้อสอบ", 409);
  }
  const submittedAt = new Date().toISOString();
  const update = await env.DB.prepare(
    `UPDATE practice_attempts
        SET status = 'submitted', score = ?, section_scores_json = ?,
            passed = ?, submitted_at = ?
      WHERE id = ? AND user_id = ? AND status = 'in_progress'
      RETURNING id`
  ).bind(
    result.score, JSON.stringify(result.section_scores), result.passed ? 1 : 0,
    submittedAt, attemptId, profileId
  ).first();
  if (!update) {
    const latest = await loadOwnedAttempt(env, attemptId, profileId);
    if (latest?.status === "submitted") return json({ data: { result: await loadPracticeResult(env, latest) } });
    return fail("ATTEMPT_SUBMISSION_CONFLICT", "การสอบถูกส่งหรือเปลี่ยนสถานะไปแล้ว", 409);
  }
  const submitted = await loadOwnedAttempt(env, attemptId, profileId);
  return json({ data: { result: await loadPracticeResult(env, submitted) } });
}

async function getResult(env, attemptId, profileId) {
  if (!ATTEMPT_ID.test(attemptId)) return fail("INVALID_ATTEMPT_ID", "รหัสการสอบไม่ถูกต้อง", 400);
  const attempt = await loadOwnedAttempt(env, attemptId, profileId);
  if (!attempt) return fail("ATTEMPT_NOT_FOUND", "ไม่พบการสอบนี้", 404);
  if (attempt.status !== "submitted") return fail("ATTEMPT_NOT_SUBMITTED", "ยังไม่สามารถดูเฉลยได้ก่อนส่งข้อสอบ", 409);
  return json({ data: { result: await loadPracticeResult(env, attempt) } });
}

export async function handlePracticeEngine(request, env, url) {
  if (env.APP_ENV !== "preview" || env.AUTH_ENABLED !== "true" || env.PRACTICE_BANK_API_ENABLED !== "true") {
    return fail("PRACTICE_BANK_API_NOT_ENABLED", "Practice Bank API ยังไม่เปิดใช้งานใน Staging", 404);
  }
  try {
    if (request.method === "GET" && url.pathname === "/api/practice/sets") {
      const auth = await getSession(request, env);
      if (auth.response) return auth.response;
      return await listSets(env);
    }
    const catalog = url.pathname.match(/^\/api\/practice\/sets\/([^/]+)\/catalog$/);
    if (request.method === "GET" && catalog) {
      const auth = await getSession(request, env);
      if (auth.response) return auth.response;
      return await getSetCatalog(env, decodeURIComponent(catalog[1]));
    }
    if (request.method === "POST" && url.pathname === "/api/practice/attempts") {
      const auth = await mutationSession(request, env);
      if (auth.response) return auth.response;
      return await startPracticeAttempt(request, env, auth.session.profile_id);
    }
    const match = url.pathname.match(/^\/api\/practice\/attempts\/([^/]+)(?:\/(answers|submit|result))?$/);
    if (match) {
      const attemptId = decodeURIComponent(match[1]);
      const action = match[2] || "";
      if (request.method === "GET" && !action) {
        const auth = await getSession(request, env);
        if (auth.response) return auth.response;
        return await getAttempt(request, env, attemptId, auth.session.profile_id);
      }
      if (request.method === "POST" && action === "answers") {
        const auth = await mutationSession(request, env);
        if (auth.response) return auth.response;
        return await saveAnswers(request, env, attemptId, auth.session.profile_id);
      }
      if (request.method === "POST" && action === "submit") {
        const auth = await mutationSession(request, env);
        if (auth.response) return auth.response;
        return await submitAttempt(request, env, attemptId, auth.session.profile_id);
      }
      if (request.method === "GET" && action === "result") {
        const auth = await getSession(request, env);
        if (auth.response) return auth.response;
        return await getResult(env, attemptId, auth.session.profile_id);
      }
    }
    return null;
  } catch {
    return fail("INTERNAL_ERROR", "เกิดข้อผิดพลาดในการประมวลผล Practice Bank API", 500);
  }
}
