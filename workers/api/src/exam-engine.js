import { getAuthenticatedSession, verifySessionCsrf } from "./auth.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  }
});

const fail = (code, message, status) => json({ error: code, message }, status);

const ALLOWED_QUESTION_COUNTS = new Set([10, 25, 50, 100]);
const ALLOWED_MODES = new Set(["practice", "simulation", "full_simulation"]);
const MOCK_DURATION_SECONDS = 3600;
const FULL_SIMULATION_DURATION_SECONDS = 10800;
const MAX_BODY_BYTES = 64 * 1024;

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

function parseIdSnapshot(value) {
  try {
    const ids = JSON.parse(value);
    return Array.isArray(ids) && ids.every(id => Number.isSafeInteger(id) && id > 0)
      ? ids
      : null;
  } catch {
    return null;
  }
}

function parseChoices(value) {
  try {
    const choices = JSON.parse(value);
    return Array.isArray(choices) ? choices : [];
  } catch {
    return [];
  }
}

async function authenticatedMutation(request, env) {
  const session = await getAuthenticatedSession(request, env);
  if (!session) return { error: fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบก่อนทำข้อสอบ", 401) };
  if (!await verifySessionCsrf(request, env, session)) {
    return { error: fail("CSRF_INVALID", "คำขอไม่ผ่านการตรวจสอบความปลอดภัย กรุณาโหลดหน้าเว็บใหม่", 403) };
  }
  return { session };
}

async function allowAttemptStart(env, profileId) {
  const accepted = await env.DB.prepare(
    `INSERT INTO auth_audit_log (profile_id, event_type, event_detail)
     SELECT ?, 'attempt_start', 'api'
      WHERE (
        SELECT COUNT(*) FROM auth_audit_log
         WHERE profile_id = ? AND event_type = 'attempt_start'
           AND created_at >= datetime('now', '-1 hour')
      ) < 10
     RETURNING id`
  ).bind(profileId, profileId).first();
  return !!accepted;
}

async function startAttempt(request, env) {
  const auth = await authenticatedMutation(request, env);
  if (auth.error) return auth.error;

  const parsed = await readJson(request);
  if (parsed.error) {
    return parsed.error === "BODY_TOO_LARGE"
      ? fail("BODY_TOO_LARGE", "ข้อมูลคำขอมีขนาดใหญ่เกินไป", 413)
      : fail("INVALID_JSON", "รูปแบบ JSON ไม่ถูกต้อง", 400);
  }

  let { exam_year_id: examYearId, question_count: questionCount, mode = "practice" } = parsed.value;
  const examSetId = parsed.value.exam_set_id ?? null;
  const subcategoryId = parsed.value.subcategory_id ?? null;
  const difficulty = parsed.value.difficulty ?? null;
  if (examSetId !== null && (!Number.isSafeInteger(examSetId) || examSetId <= 0)) {
    return fail("INVALID_EXAM_SET", "รหัสชุดข้อสอบไม่ถูกต้อง", 400);
  }
  if (subcategoryId !== null && (typeof subcategoryId !== "string" || !/^[a-z0-9-]{2,80}$/.test(subcategoryId))) {
    return fail("INVALID_SUBJECT", "รหัสรายวิชาไม่ถูกต้อง", 400);
  }
  if (difficulty !== null && !["easy", "medium", "hard"].includes(difficulty)) {
    return fail("INVALID_DIFFICULTY", "ระดับความยากไม่ถูกต้อง", 400);
  }
  if (!ALLOWED_QUESTION_COUNTS.has(questionCount)) {
    return fail("INVALID_QUESTION_COUNT", "จำนวนข้อสอบต้องเป็น 10, 25, 50 หรือ 100 ข้อ", 400);
  }
  if (!ALLOWED_MODES.has(mode)) {
    return fail("INVALID_EXAM_MODE", "รูปแบบการสอบไม่ถูกต้อง", 400);
  }
  if ((mode === "full_simulation" && questionCount !== 100) ||
      (mode !== "full_simulation" && questionCount === 100)) {
    return fail("INVALID_BLUEPRINT", "สนามจำลองเต็มรูปแบบต้องมี 100 ข้อเท่านั้น", 400);
  }
  if (mode === "full_simulation" && (examSetId !== null || subcategoryId !== null)) {
    return fail("INVALID_BLUEPRINT_SCOPE", "สนามจำลองเต็มรูปแบบใช้คลังข้อสอบรวมทุกปีและทุกหมวดวิชา", 400);
  }

  let examSet = null;
  if (examSetId !== null) {
    examSet = await env.DB.prepare(
      "SELECT id, exam_year_id, title FROM exam_sets WHERE id = ? AND is_active = 1 LIMIT 1"
    ).bind(examSetId).first();
    if (!examSet) return fail("EXAM_SET_NOT_FOUND", "ไม่พบชุดข้อสอบหรือชุดข้อสอบยังไม่เปิดใช้งาน", 404);
    if (examYearId !== undefined && examYearId !== null && examYearId !== examSet.exam_year_id) {
      return fail("EXAM_SET_YEAR_MISMATCH", "ปีข้อสอบไม่ตรงกับชุดข้อสอบที่เลือก", 400);
    }
    examYearId = examSet.exam_year_id;
  }
  if (mode === "full_simulation") {
    const latestYear = await env.DB.prepare(
      "SELECT id, year_be, label FROM exam_years WHERE is_active = 1 ORDER BY year_be DESC LIMIT 1"
    ).first();
    if (!latestYear) return fail("EXAM_YEAR_NOT_FOUND", "ไม่พบปีข้อสอบที่เปิดใช้งาน", 404);
    examYearId = latestYear.id;
  } else if (!Number.isSafeInteger(examYearId) || examYearId <= 0) {
    return fail("INVALID_EXAM_YEAR", "รหัสปีข้อสอบไม่ถูกต้อง", 400);
  }

  const year = await env.DB.prepare(
    "SELECT id, year_be, label FROM exam_years WHERE id = ? AND is_active = 1 LIMIT 1"
  ).bind(examYearId).first();
  if (!year) return fail("EXAM_YEAR_NOT_FOUND", "ไม่พบปีข้อสอบหรือปีข้อสอบยังไม่เปิดใช้งาน", 404);
  if (subcategoryId !== null) {
    const subject = await env.DB.prepare(
      "SELECT id FROM subcategories WHERE id = ? AND is_active = 1 LIMIT 1"
    ).bind(subcategoryId).first();
    if (!subject) return fail("SUBJECT_NOT_FOUND", "ไม่พบรายวิชาหรือรายวิชายังไม่เปิดใช้งาน", 404);
  }

  let rows = [];
  let blueprintTopics = [];
  if (mode === "full_simulation") {
    const blueprint = await env.DB.prepare(
      "SELECT id, total_questions, duration_seconds, status FROM exam_blueprints WHERE id = ? LIMIT 1"
    ).bind("kpor-gpa3-100-v1").first();
    if (!blueprint || blueprint.status !== "active") {
      return fail("BLUEPRINT_NOT_ACTIVE", "Blueprint ยังไม่เปิดใช้งานโดย Admin", 409);
    }
    if (Number(blueprint.total_questions) !== 100 || Number(blueprint.duration_seconds) !== 10800) {
      return fail("BLUEPRINT_CONFIGURATION_INVALID", "Blueprint ต้องกำหนด 100 ข้อและเวลา 180 นาที", 409);
    }
    const topicResult = await env.DB.prepare(
      `SELECT t.id, t.title, t.question_count, t.sort_order,
              s.id AS section_id, s.section_code, s.title AS section_title,
              s.sort_order AS section_sort_order, s.question_count AS section_question_count,
              s.pass_percent
         FROM exam_blueprint_topics t
         JOIN exam_blueprint_sections s ON s.id = t.section_id
        WHERE s.blueprint_id = ?
        ORDER BY s.sort_order, t.sort_order`
    ).bind(blueprint.id).all();
    blueprintTopics = topicResult.results || [];
    const totalAllocation = blueprintTopics.reduce((sum, topic) => sum + Number(topic.question_count), 0);
    if (blueprintTopics.length !== 20 || totalAllocation !== 100) {
      return fail("BLUEPRINT_CONFIGURATION_INVALID", "Blueprint ต้องมี 20 หัวข้อ รวม 100 ข้อ", 409);
    }
    const shortages = [];
    for (const topic of blueprintTopics) {
      const selected = await env.DB.prepare(
        `SELECT q.id, q.question_text, COALESCE(qg.passage_content, q.passage) AS passage,
                qg.passage_title AS passage_title, qg.instruction_text AS group_instruction,
                q.choices, q.difficulty, q.subcategory_id, sc.name AS subject_name,
                sg.name AS subject_group_name, ? AS blueprint_topic_id,
                ? AS blueprint_section_code, ? AS blueprint_section_title, ? AS blueprint_topic_title
           FROM question_blueprint_mappings m
           JOIN questions q ON q.id = m.question_id AND q.is_active = 1
           LEFT JOIN question_groups qg ON qg.id = q.question_group_id
           LEFT JOIN subcategories sc ON sc.id = q.subcategory_id AND sc.is_active = 1
           LEFT JOIN subject_groups sg ON sg.id = sc.subject_group_id AND sg.is_active = 1
          WHERE m.topic_id = ? AND m.status = 'approved'
          ORDER BY RANDOM()
          LIMIT ?`
      ).bind(topic.id, topic.section_code, topic.section_title, topic.title, topic.id,
             Number(topic.question_count)).all();
      const topicRows = selected.results || [];
      if (topicRows.length !== Number(topic.question_count)) {
        shortages.push({
          topic_id: topic.id, topic_title: topic.title,
          required: Number(topic.question_count), available: topicRows.length
        });
        continue;
      }
      rows.push(...topicRows);
    }
    if (shortages.length) {
      return json({
        error: "INSUFFICIENT_BLUEPRINT_QUESTIONS",
        message: "ข้อสอบที่ Admin อนุมัติยังไม่ครบตาม Blueprint จึงยังเริ่มสนามจำลองไม่ได้",
        shortages
      }, 422);
    }
  } else {    const setFilter = examSetId !== null ? "AND (EXISTS (SELECT 1 FROM exam_set_questions esq WHERE esq.exam_set_id = ? AND esq.question_id = q.id) OR q.exam_set_id = ?)" : "";
    const subjectFilter = subcategoryId !== null ? "AND q.subcategory_id = ?" : "";
    const difficultyFilter = difficulty !== null ? "AND q.difficulty = ?" : "";
    const scopeParams = [
      ...(examSetId !== null ? [examSetId, examSetId] : []),
      ...(subcategoryId !== null ? [subcategoryId] : []),
      ...(difficulty !== null ? [difficulty] : [])
    ];
    const unseen = await env.DB.prepare(
      `SELECT q.id, q.question_text, COALESCE(qg.passage_content, q.passage) AS passage,
                qg.passage_title AS passage_title, qg.instruction_text AS group_instruction, q.choices, q.difficulty,
              q.subcategory_id, sc.name AS subject_name,
              sg.name AS subject_group_name
         FROM questions q
         LEFT JOIN question_groups qg ON qg.id = q.question_group_id
         LEFT JOIN subcategories sc
           ON sc.id = q.subcategory_id AND sc.is_active = 1
         LEFT JOIN subject_groups sg
           ON sg.id = sc.subject_group_id AND sg.is_active = 1
        WHERE q.exam_year_id = ? AND q.is_active = 1
          ${setFilter} ${subjectFilter} ${difficultyFilter}
          AND (q.subcategory_id IS NULL OR sg.id IS NOT NULL)
          AND NOT EXISTS (
            SELECT 1 FROM user_seen_questions seen
             WHERE seen.profile_id = ? AND seen.question_id = q.id
          )
        ORDER BY RANDOM()
        LIMIT ?`
    ).bind(examYearId, ...scopeParams, auth.session.profile_id, questionCount).all();
    const unseenRows = unseen.results || [];
    rows = unseenRows;
    const remainingCount = questionCount - unseenRows.length;
    if (remainingCount > 0) {
      const selectedIds = unseenRows.map(row => row.id);
      const exclusion = selectedIds.length
        ? `AND q.id NOT IN (${selectedIds.map(() => "?").join(",")})`
        : "";
      const fallback = await env.DB.prepare(
        `SELECT q.id, q.question_text, COALESCE(qg.passage_content, q.passage) AS passage,
                qg.passage_title AS passage_title, qg.instruction_text AS group_instruction, q.choices, q.difficulty,
                q.subcategory_id, sc.name AS subject_name,
                sg.name AS subject_group_name
           FROM questions q
         LEFT JOIN question_groups qg ON qg.id = q.question_group_id
           LEFT JOIN subcategories sc
             ON sc.id = q.subcategory_id AND sc.is_active = 1
           LEFT JOIN subject_groups sg
             ON sg.id = sc.subject_group_id AND sg.is_active = 1
          WHERE q.exam_year_id = ? AND q.is_active = 1
            ${setFilter} ${subjectFilter} ${difficultyFilter}
            AND (q.subcategory_id IS NULL OR sg.id IS NOT NULL)
            ${exclusion}
          ORDER BY RANDOM()
          LIMIT ?`
      ).bind(examYearId, ...scopeParams, ...selectedIds, remainingCount).all();
      rows = [...unseenRows, ...(fallback.results || [])];
    }
  }
  if (rows.length < questionCount) {
    return fail("INSUFFICIENT_QUESTIONS", `คลังข้อสอบมีข้อสอบที่พร้อมใช้งานเพียง ${rows.length} ข้อ`, 422);
  }
  if (!await allowAttemptStart(env, auth.session.profile_id)) {
    return fail("ATTEMPT_RATE_LIMITED", "เริ่มชุดข้อสอบครบจำนวนที่กำหนดแล้ว กรุณาลองใหม่ภายหลัง", 429);
  }

  const attemptId = crypto.randomUUID();
  const questionIds = rows.map(row => row.id);
  const timeLimitSeconds = mode === "simulation"
    ? MOCK_DURATION_SECONDS
    : mode === "full_simulation" ? FULL_SIMULATION_DURATION_SECONDS : null;
  await env.DB.prepare(
    `INSERT INTO user_attempts
       (id, user_id, exam_year_id, exam_set_id, question_count, mode, status, question_ids_json,
        time_limit_seconds, deadline_at, started_at)
     VALUES (?, ?, ?, ?, ?, ?, 'in_progress', ?, ?,
        CASE WHEN ? IS NULL THEN NULL
             ELSE strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+' || ? || ' seconds') END,
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`
  ).bind(
    attemptId, auth.session.profile_id, examYearId, examSetId, questionCount, mode,
    JSON.stringify(questionIds), timeLimitSeconds, timeLimitSeconds, timeLimitSeconds
  ).run();
  if (mode === "full_simulation") {
    let position = 1;
    const snapshotUpdates = blueprintTopics.map(topic => {
      const first = position;
      position += Number(topic.question_count);
      return env.DB.prepare(
        "UPDATE exam_attempt_questions SET topic_id = ?, section_code = ? WHERE user_attempt_id = ? AND position >= ? AND position < ?"
      ).bind(topic.id, topic.section_code, attemptId, first, position);
    });
    await env.DB.batch(snapshotUpdates);
  }
  const timing = await env.DB.prepare(
    "SELECT started_at, deadline_at FROM user_attempts WHERE id = ? AND user_id = ?"
  ).bind(attemptId, auth.session.profile_id).first();

  return json({
    data: {
      attempt: {
        id: attemptId,
        exam_year_id: examYearId,
        exam_set_id: examSetId,
        exam_set_title: examSet?.title || null,
        exam_year_label: mode === "full_simulation" ? "รวมข้อสอบหลายปี" : (year.label || `พ.ศ. ${year.year_be}`),
        question_count: questionCount,
        mode,
        time_limit_seconds: timeLimitSeconds,
        started_at: timing?.started_at || new Date().toISOString(),
        deadline_at: timing?.deadline_at || null
      },
      questions: rows.map(row => ({
        id: row.id,
        question_text: row.question_text,
        passage: row.passage ?? null,
        passage_title: row.passage_title ?? null,
        group_instruction: row.group_instruction ?? null,
        choices: parseChoices(row.choices),
        difficulty: row.difficulty ?? null,
        subcategory_id: row.subcategory_id ?? null,
        subject_name: row.subject_name ?? null,
        subject_group_name: row.subject_group_name ?? null,
        blueprint_topic_title: row.blueprint_topic_title ?? null,
        blueprint_section_code: row.blueprint_section_code ?? null,
        blueprint_section_title: row.blueprint_section_title ?? null
      }))
    }
  }, 201);
}

async function loadOwnedAttempt(env, attemptId, profileId) {
  return env.DB.prepare(
    `SELECT id, user_id, exam_year_id, question_count, mode, status,
            question_ids_json, started_at, submitted_at, score,
            time_limit_seconds, deadline_at, paused_at, remaining_seconds, exam_set_id
       FROM user_attempts
      WHERE id = ? AND user_id = ?
      LIMIT 1`
  ).bind(attemptId, profileId).first();
}

async function loadResult(env, attempt) {
  const ids = parseIdSnapshot(attempt.question_ids_json);
  if (!ids) throw new Error("ATTEMPT_QUESTION_SNAPSHOT_INVALID");
  const placeholders = ids.map(() => "?").join(",");
  const result = await env.DB.prepare(
    `SELECT q.id, q.question_text, COALESCE(qg.passage_content, q.passage) AS passage,
                qg.passage_title AS passage_title, qg.instruction_text AS group_instruction, q.choices, q.correct_index,
            q.explanation, q.difficulty, q.subcategory_id,
            sc.name AS subject_name, sg.name AS subject_group_name, ua.selected_index,
            eaq.topic_id AS blueprint_topic_id, eaq.section_code AS blueprint_section_code,
            bt.title AS blueprint_topic_title
       FROM questions q
         LEFT JOIN question_groups qg ON qg.id = q.question_group_id
       LEFT JOIN subcategories sc ON sc.id = q.subcategory_id
       LEFT JOIN subject_groups sg ON sg.id = sc.subject_group_id
       LEFT JOIN user_answers ua
         ON ua.attempt_id = ? AND ua.question_id = q.id
       LEFT JOIN exam_attempt_questions eaq
         ON eaq.user_attempt_id = ? AND eaq.question_id = q.id
      WHERE q.id IN (${placeholders})`
  ).bind(attempt.id, attempt.id, ...ids).all();

  const byId = new Map((result.results || []).map(row => [row.id, row]));
  const questions = ids.map(id => {
    const row = byId.get(id);
    if (!row) return null;
    return {
      id: row.id,
      question_text: row.question_text,
      passage: row.passage ?? null,
      passage_title: row.passage_title ?? null,
      group_instruction: row.group_instruction ?? null,
      choices: parseChoices(row.choices),
      selected_index: row.selected_index ?? null,
      correct_index: row.correct_index,
      is_correct: row.selected_index !== null && row.selected_index === row.correct_index,
      explanation: row.explanation ?? null,
      difficulty: row.difficulty ?? null,
      subcategory_id: row.subcategory_id ?? null,
      subject_name: row.subject_name ?? null,
      subject_group_name: row.subject_group_name ?? null,
      blueprint_topic_id: row.blueprint_topic_id ?? null,
      blueprint_section_code: row.blueprint_section_code ?? null
    };
  }).filter(Boolean);

  const score = Number(attempt.score || 0);
  const total = Number(attempt.question_count);
  let sectionResults = [];
  let passed = null;
  if (attempt.mode === "full_simulation") {
    const sectionConfig = await env.DB.prepare(
      `SELECT id, section_code, title, question_count, pass_percent, sort_order
         FROM exam_blueprint_sections
        WHERE blueprint_id = ?
        ORDER BY sort_order`
    ).bind("kpor-gpa3-100-v1").all();
    sectionResults = (sectionConfig.results || []).map(section => {
      const sectionQuestions = questions.filter(q => q.blueprint_section_code === section.section_code);
      const sectionScore = sectionQuestions.filter(q => q.is_correct).length;
      const requiredScore = Math.ceil(Number(section.question_count) * Number(section.pass_percent) / 100);
      return {
        section_code: section.section_code, title: section.title,
        score: sectionScore, total: Number(section.question_count),
        pass_percent: Number(section.pass_percent), required_score: requiredScore,
        passed: sectionScore >= requiredScore
      };
    });
    passed = sectionResults.length === 3 && sectionResults.every(section => section.passed);
  }

  return {
    attempt_id: attempt.id,
    exam_year_id: attempt.exam_year_id,
    mode: attempt.mode,
    is_passed: passed,
    sections: sectionResults,
    status: attempt.status,
    time_limit_seconds: attempt.time_limit_seconds ?? null,
    deadline_at: attempt.deadline_at ?? null,
    score,
    total,
    percentage: total ? Math.round((score / total) * 10000) / 100 : 0,
    xp_earned: score * 10,
    started_at: attempt.started_at,
    submitted_at: attempt.submitted_at,
    questions
  };
}


async function expireAttempt(env, attempt) {
  if (!attempt || attempt.status !== "in_progress" || !attempt.deadline_at) return attempt;
  const expiry = await env.DB.prepare(
    "SELECT CASE WHEN datetime(?) <= datetime('now') THEN 1 ELSE 0 END AS expired"
  ).bind(attempt.deadline_at).first();
  if (!Number(expiry?.expired)) return attempt;

  const scoreRow = await env.DB.prepare(
    "SELECT COUNT(*) AS score FROM user_answers ua " +
    "INNER JOIN questions q ON q.id = ua.question_id " +
    "WHERE ua.attempt_id = ? AND ua.selected_index = q.correct_index"
  ).bind(attempt.id).first();
  const score = Number(scoreRow?.score || 0);
  const randomFraction = crypto.getRandomValues(new Uint32Array(1))[0].toString().padStart(10, '0');
  const marker = new Date().toISOString().replace(/(\.\d{3})Z$/, '$1' + randomFraction + 'Z');
  const results = await env.DB.batch([
    env.DB.prepare(
      "UPDATE user_attempts SET status = 'expired', score = ?, submitted_at = ? " +
      "WHERE id = ? AND user_id = ? AND status = 'in_progress' " +
      "AND deadline_at IS NOT NULL AND datetime(deadline_at) <= datetime('now')"
    ).bind(score, marker, attempt.id, attempt.user_id),
    env.DB.prepare(
      "UPDATE profiles SET xp = xp + ? WHERE id = ? AND EXISTS (" +
      "SELECT 1 FROM user_attempts WHERE id = ? AND user_id = ? " +
      "AND status = 'expired' AND submitted_at = ?)"
    ).bind(score * 10, attempt.user_id, attempt.id, attempt.user_id, marker),
    env.DB.prepare(
      "INSERT INTO user_seen_questions (profile_id, question_id, seen_at) " +
      "SELECT ?, CAST(value AS INTEGER), ? FROM json_each(?) WHERE EXISTS (" +
      "SELECT 1 FROM user_attempts WHERE id = ? AND user_id = ? " +
      "AND status = 'expired' AND submitted_at = ?) " +
      "ON CONFLICT(profile_id, question_id) DO NOTHING"
    ).bind(attempt.user_id, marker, attempt.question_ids_json, attempt.id, attempt.user_id, marker)
  ]);
  const claimed = Number(results?.[0]?.meta?.changes ?? results?.[0]?.changes ?? 0) === 1;
  return claimed
    ? loadOwnedAttempt(env, attempt.id, attempt.user_id)
    : loadOwnedAttempt(env, attempt.id, attempt.user_id);
}

async function pauseAttempt(request, env, attemptId) {
  const auth = await authenticatedMutation(request, env);
  if (auth.error) return auth.error;
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) return fail("INVALID_ATTEMPT_ID", "รหัสชุดข้อสอบไม่ถูกต้อง", 400);
  let attempt = await loadOwnedAttempt(env, attemptId, auth.session.profile_id);
  if (!attempt) return fail("ATTEMPT_NOT_FOUND", "ไม่พบชุดข้อสอบนี้", 404);
  if (attempt.mode !== "full_simulation") return fail("PAUSE_NOT_SUPPORTED", "รองรับการพักสอบเฉพาะสนามจำลองเต็มรูปแบบ", 409);
  if (attempt.status === "paused") {
    return json({ data: { attempt_id: attempt.id, status: "paused", remaining_seconds: attempt.remaining_seconds } });
  }
  if (attempt.status !== "in_progress") return fail("ATTEMPT_NOT_ACTIVE", "ชุดข้อสอบนี้ไม่อยู่ในสถานะที่พักสอบได้", 409);
  attempt = await expireAttempt(env, attempt);
  if (attempt?.status === "expired") return fail("ATTEMPT_EXPIRED", "หมดเวลาสอบแล้ว ระบบบันทึกคะแนนอัตโนมัติ", 409);
  const update = await env.DB.prepare(
    "UPDATE user_attempts SET status = 'paused', " +
    "paused_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), " +
    "remaining_seconds = CAST((julianday(deadline_at) - julianday('now')) * 86400 AS INTEGER), " +
    "deadline_at = NULL WHERE id = ? AND user_id = ? AND status = 'in_progress' " +
    "AND deadline_at IS NOT NULL " +
    "AND CAST((julianday(deadline_at) - julianday('now')) * 86400 AS INTEGER) > 0"
  ).bind(attemptId, auth.session.profile_id).run();
  const changes = Number(update?.meta?.changes ?? update?.changes ?? 0);
  if (changes !== 1) return fail("ATTEMPT_PAUSE_CONFLICT", "ไม่สามารถพักสอบได้ กรุณาโหลดสถานะล่าสุด", 409);
  const paused = await loadOwnedAttempt(env, attemptId, auth.session.profile_id);
  return json({ data: { attempt_id: paused.id, status: paused.status,
    paused_at: paused.paused_at, remaining_seconds: paused.remaining_seconds } });
}

async function continuePausedAttempt(request, env, attemptId) {
  const auth = await authenticatedMutation(request, env);
  if (auth.error) return auth.error;
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) return fail("INVALID_ATTEMPT_ID", "รหัสชุดข้อสอบไม่ถูกต้อง", 400);
  const attempt = await loadOwnedAttempt(env, attemptId, auth.session.profile_id);
  if (!attempt) return fail("ATTEMPT_NOT_FOUND", "ไม่พบชุดข้อสอบนี้", 404);
  if (attempt.mode !== "full_simulation" || attempt.status !== "paused" ||
      !Number.isSafeInteger(Number(attempt.remaining_seconds)) || Number(attempt.remaining_seconds) <= 0) {
    return fail("ATTEMPT_NOT_PAUSED", "ไม่พบสนามสอบที่อยู่ในสถานะพักสอบ", 409);
  }
  const update = await env.DB.prepare(
    "UPDATE user_attempts SET status = 'in_progress', paused_at = NULL, " +
    "deadline_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+' || remaining_seconds || ' seconds'), " +
    "remaining_seconds = NULL WHERE id = ? AND user_id = ? AND status = 'paused' AND remaining_seconds > 0"
  ).bind(attemptId, auth.session.profile_id).run();
  const changes = Number(update?.meta?.changes ?? update?.changes ?? 0);
  if (changes !== 1) return fail("ATTEMPT_RESUME_CONFLICT", "ไม่สามารถทำข้อสอบต่อได้ กรุณาลองใหม่", 409);
  return await resumeAttempt(env, attemptId, auth.session.profile_id);
}

async function saveAttemptAnswers(request, env, attemptId) {
  const auth = await authenticatedMutation(request, env);
  if (auth.error) return auth.error;
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) {
    return fail("INVALID_ATTEMPT_ID", "รหัสชุดข้อสอบไม่ถูกต้อง", 400);
  }
  let attempt = await loadOwnedAttempt(env, attemptId, auth.session.profile_id);
  if (!attempt) return fail("ATTEMPT_NOT_FOUND", "ไม่พบชุดข้อสอบนี้", 404);
  if (attempt.status !== "in_progress") {
    return fail("ATTEMPT_NOT_ACTIVE", "ชุดข้อสอบนี้ไม่อยู่ในสถานะที่บันทึกคำตอบได้", 409);
  }
  if (attempt.deadline_at) {
    attempt = await expireAttempt(env, attempt);
    if (attempt?.status === "expired") {
      return fail("ATTEMPT_EXPIRED", "หมดเวลาสอบแล้ว ระบบปิดรับคำตอบและบันทึกคะแนนอัตโนมัติ", 409);
    }
  }

  const parsed = await readJson(request);
  if (parsed.error) {
    return parsed.error === "BODY_TOO_LARGE"
      ? fail("BODY_TOO_LARGE", "ข้อมูลคำตอบมีขนาดใหญ่เกินไป", 413)
      : fail("INVALID_JSON", "รูปแบบ JSON ไม่ถูกต้อง", 400);
  }
  const answers = parsed.value.answers;
  if (!Array.isArray(answers) || answers.length > attempt.question_count) {
    return fail("INVALID_ANSWERS", "รูปแบบคำตอบไม่ถูกต้อง", 400);
  }
  const snapshotIds = parseIdSnapshot(attempt.question_ids_json);
  if (!snapshotIds || snapshotIds.length !== attempt.question_count) {
    return fail("ATTEMPT_QUESTION_SNAPSHOT_INVALID", "ข้อมูลชุดข้อสอบไม่ถูกต้อง", 500);
  }
  const allowedIds = new Set(snapshotIds);
  const seen = new Set();
  for (const answer of answers) {
    if (!answer || !Number.isSafeInteger(answer.question_id) ||
        !Number.isSafeInteger(answer.selected_index) || answer.selected_index < 0 ||
        !allowedIds.has(answer.question_id) || seen.has(answer.question_id)) {
      return fail("INVALID_ANSWERS", "พบคำตอบซ้ำหรือคำตอบที่ไม่อยู่ในชุดข้อสอบ", 400);
    }
    seen.add(answer.question_id);
  }

  if (answers.length) {
    const ids = [...seen];
    const placeholders = ids.map(() => "?").join(",");
    const rows = await env.DB.prepare(
      "SELECT id, choices FROM questions WHERE id IN (" + placeholders + ")"
    ).bind(...ids).all();
    const byId = new Map((rows.results || []).map(row => [row.id, row]));
    if (byId.size !== ids.length) {
      return fail("ATTEMPT_QUESTION_MISSING", "ข้อสอบบางข้อไม่พร้อมใช้งานแล้ว", 409);
    }
    for (const answer of answers) {
      if (answer.selected_index >= parseChoices(byId.get(answer.question_id).choices).length) {
        return fail("ANSWER_OUT_OF_RANGE", "ตัวเลือกคำตอบไม่ถูกต้อง", 400);
      }
    }
    const result = await env.DB.prepare(
      "INSERT INTO user_answers (attempt_id, question_id, selected_index) " +
      "SELECT ?, CAST(json_extract(value, '$.question_id') AS INTEGER), " +
      "CAST(json_extract(value, '$.selected_index') AS INTEGER) FROM json_each(?) " +
      "WHERE EXISTS (SELECT 1 FROM user_attempts WHERE id = ? AND user_id = ? " +
      "AND status = 'in_progress' AND (deadline_at IS NULL OR datetime(deadline_at) > datetime('now'))) " +
      "ON CONFLICT(attempt_id, question_id) DO UPDATE SET " +
      "selected_index = excluded.selected_index, answered_at = CURRENT_TIMESTAMP"
    ).bind(attemptId, JSON.stringify(answers), attemptId, auth.session.profile_id).run();
    const changes = Number(result?.meta?.changes ?? result?.changes ?? 0);
    if (changes !== answers.length) {
      const latest = await loadOwnedAttempt(env, attemptId, auth.session.profile_id);
      if (latest?.status === "in_progress" && latest.deadline_at) {
        const expiredAttempt = await expireAttempt(env, latest);
        if (expiredAttempt?.status === "expired") {
          return fail("ATTEMPT_EXPIRED", "หมดเวลาสอบแล้ว ระบบปิดรับคำตอบและบันทึกคะแนนอัตโนมัติ", 409);
        }
      }
      return fail("ATTEMPT_NOT_ACTIVE", "ชุดข้อสอบถูกปิดรับคำตอบแล้ว", 409);
    }
  }
  return json({ data: { attempt_id: attemptId, saved_count: answers.length, saved_at: new Date().toISOString() } });
}


async function resumeAttempt(env, attemptId, profileId) {
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) {
    return fail("INVALID_ATTEMPT_ID", "รหัสชุดข้อสอบไม่ถูกต้อง", 400);
  }
  let attempt = await loadOwnedAttempt(env, attemptId, profileId);
  if (!attempt) return fail("ATTEMPT_NOT_FOUND", "ไม่พบชุดข้อสอบนี้", 404);
  if (attempt.status !== "in_progress" && attempt.status !== "paused") {
    return fail("ATTEMPT_NOT_ACTIVE", "ชุดข้อสอบนี้ไม่อยู่ในสถานะที่กลับมาทำต่อได้", 409);
  }
  if (attempt.status === "in_progress" && attempt.deadline_at) {
    attempt = await expireAttempt(env, attempt);
    if (attempt?.status === "expired") {
      return fail("ATTEMPT_EXPIRED", "ชุดข้อสอบหมดเวลาแล้ว", 409);
    }
  }
  const ids = parseIdSnapshot(attempt.question_ids_json);
  if (!ids || ids.length !== attempt.question_count) {
    return fail("ATTEMPT_QUESTION_SNAPSHOT_INVALID", "ข้อมูลชุดข้อสอบไม่ถูกต้อง", 500);
  }
  const placeholders = ids.map(() => "?").join(",");
  const result = await env.DB.prepare(
    `SELECT q.id, q.question_text, COALESCE(qg.passage_content, q.passage) AS passage,
            qg.passage_title AS passage_title, qg.instruction_text AS group_instruction,
            q.choices, q.difficulty, q.subcategory_id, sc.name AS subject_name,
            sg.name AS subject_group_name, ua.selected_index,
            eaq.topic_id AS blueprint_topic_id, eaq.section_code AS blueprint_section_code,
            bt.title AS blueprint_topic_title
       FROM questions q
       LEFT JOIN question_groups qg ON qg.id = q.question_group_id
       LEFT JOIN subcategories sc ON sc.id = q.subcategory_id
       LEFT JOIN subject_groups sg ON sg.id = sc.subject_group_id
       LEFT JOIN user_answers ua ON ua.attempt_id = ? AND ua.question_id = q.id
       LEFT JOIN exam_attempt_questions eaq ON eaq.user_attempt_id = ? AND eaq.question_id = q.id
       LEFT JOIN exam_blueprint_topics bt ON bt.id = eaq.topic_id
      WHERE q.id IN (${placeholders})`
  ).bind(attempt.id, attempt.id, ...ids).all();
  const byId = new Map((result.results || []).map(row => [row.id, row]));
  if (byId.size !== ids.length) {
    return fail("ATTEMPT_QUESTION_MISSING", "ข้อสอบบางข้อไม่พร้อมใช้งานแล้ว", 409);
  }
  return json({ data: {
    attempt: {
      id: attempt.id,
      exam_year_id: attempt.exam_year_id,
      exam_set_id: attempt.exam_set_id ?? null,
      question_count: attempt.question_count,
      mode: attempt.mode,
      started_at: attempt.started_at,
      time_limit_seconds: attempt.time_limit_seconds ?? null,
      deadline_at: attempt.deadline_at ?? null,
      status: attempt.status,
      paused_at: attempt.paused_at ?? null,
      remaining_seconds: attempt.remaining_seconds ?? null,
      exam_year_label: attempt.mode === "full_simulation" ? "รวมข้อสอบหลายปี" : null
    },
    questions: ids.map(id => {
      const row = byId.get(id);
      return {
        id: row.id,
        question_text: row.question_text,
        passage: row.passage ?? null,
        passage_title: row.passage_title ?? null,
        group_instruction: row.group_instruction ?? null,
        choices: parseChoices(row.choices),
        difficulty: row.difficulty ?? null,
        subcategory_id: row.subcategory_id ?? null,
        subject_name: row.subject_name ?? null,
        subject_group_name: row.subject_group_name ?? null,
        blueprint_topic_title: row.blueprint_topic_title ?? null,
        blueprint_section_code: row.blueprint_section_code ?? null,
        selected_index: row.selected_index ?? null
      };
    })
  } });
}

async function getAttemptHistory(env, profileId, url) {
  const page = Number(url.searchParams.get("page") || 1);
  const limit = Number(url.searchParams.get("limit") || 20);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    return fail("INVALID_PAGINATION", "page ต้องเป็นจำนวนเต็มบวก และ limit ต้องอยู่ระหว่าง 1–50", 400);
  }
  const offset = (page - 1) * limit;
  const [countRow, summary, rows] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS total FROM user_attempts WHERE user_id = ?")
      .bind(profileId).first(),
    env.DB.prepare(
      "SELECT COUNT(CASE WHEN status IN ('submitted', 'expired') THEN 1 END) AS completed_count, " +
      "ROUND(AVG(CASE WHEN status IN ('submitted', 'expired') THEN score * 100.0 / question_count END), 2) AS average_percentage, " +
      "MAX(CASE WHEN status IN ('submitted', 'expired') THEN ROUND(score * 100.0 / question_count, 2) END) AS best_percentage " +
      "FROM user_attempts WHERE user_id = ?"
    ).bind(profileId).first(),
    env.DB.prepare(
      "SELECT a.id, a.exam_year_id, CASE WHEN a.mode = 'full_simulation' THEN 'รวมข้อสอบหลายปี' ELSE ey.label END AS exam_year_label, a.exam_set_id, es.title AS exam_set_title, a.question_count, " +
      "a.mode, a.status, a.score, a.time_limit_seconds, a.started_at, a.deadline_at, a.submitted_at, " +
      "CASE WHEN a.status IN ('submitted', 'expired') THEN ROUND(a.score * 100.0 / a.question_count, 2) ELSE NULL END AS percentage, " +
      "a.remaining_seconds " +
      "FROM user_attempts a LEFT JOIN exam_years ey ON ey.id = a.exam_year_id " +
      "LEFT JOIN exam_sets es ON es.id = a.exam_set_id " +
      "WHERE a.user_id = ? ORDER BY a.started_at DESC, a.id DESC LIMIT ? OFFSET ?"
    ).bind(profileId, limit, offset).all()
  ]);
  const total = Number(countRow?.total || 0);
  return json({ data: {
    summary: {
      total_attempts: total,
      completed_count: Number(summary?.completed_count || 0),
      average_percentage: summary?.average_percentage == null ? null : Number(summary.average_percentage),
      best_percentage: summary?.best_percentage == null ? null : Number(summary.best_percentage)
    },
    pagination: { page, limit, total, total_pages: Math.ceil(total / limit) },
    attempts: rows.results || []
  } });
}

async function submitAttempt(request, env, attemptId) {
  const auth = await authenticatedMutation(request, env);
  if (auth.error) return auth.error;

  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) {
    return fail("INVALID_ATTEMPT_ID", "รหัสชุดข้อสอบไม่ถูกต้อง", 400);
  }
  const attempt = await loadOwnedAttempt(env, attemptId, auth.session.profile_id);
  if (!attempt) return fail("ATTEMPT_NOT_FOUND", "ไม่พบชุดข้อสอบนี้", 404);
  if (attempt.status === "submitted" || attempt.status === "expired") {
    return json({ data: { result: await loadResult(env, attempt) } });
  }
  if (attempt.deadline_at) {
    const expiredAttempt = await expireAttempt(env, attempt);
    if (expiredAttempt?.status === "expired") {
      return json({ data: { result: await loadResult(env, expiredAttempt) } });
    }
  }
  if (attempt.status !== "in_progress") {
    return fail("ATTEMPT_NOT_ACTIVE", "ชุดข้อสอบนี้ไม่อยู่ในสถานะที่ส่งคำตอบได้", 409);
  }

  const parsed = await readJson(request);
  if (parsed.error) {
    return parsed.error === "BODY_TOO_LARGE"
      ? fail("BODY_TOO_LARGE", "ข้อมูลคำตอบมีขนาดใหญ่เกินไป", 413)
      : fail("INVALID_JSON", "รูปแบบ JSON ไม่ถูกต้อง", 400);
  }
  const answers = parsed.value.answers;
  if (!Array.isArray(answers) || answers.length > attempt.question_count) {
    return fail("INVALID_ANSWERS", "รูปแบบคำตอบไม่ถูกต้อง", 400);
  }

  const snapshotIds = parseIdSnapshot(attempt.question_ids_json);
  if (!snapshotIds || snapshotIds.length !== attempt.question_count) {
    return fail("ATTEMPT_QUESTION_SNAPSHOT_INVALID", "ข้อมูลชุดข้อสอบไม่ถูกต้อง", 500);
  }
  const allowedIds = new Set(snapshotIds);
  const seen = new Set();
  for (const answer of answers) {
    if (!answer || !Number.isSafeInteger(answer.question_id) ||
        !Number.isSafeInteger(answer.selected_index) || answer.selected_index < 0 ||
        !allowedIds.has(answer.question_id) || seen.has(answer.question_id)) {
      return fail("INVALID_ANSWERS", "พบคำตอบซ้ำหรือคำตอบที่ไม่อยู่ในชุดข้อสอบ", 400);
    }
    seen.add(answer.question_id);
  }

  const placeholders = snapshotIds.map(() => "?").join(",");
  const questionResult = await env.DB.prepare(
    `SELECT id, choices, correct_index
       FROM questions
      WHERE id IN (${placeholders})`
  ).bind(...snapshotIds).all();
  const questionMap = new Map((questionResult.results || []).map(row => [row.id, row]));
  if (questionMap.size !== snapshotIds.length) {
    return fail("ATTEMPT_QUESTION_MISSING", "ข้อสอบบางข้อไม่พร้อมใช้งานแล้ว", 409);
  }

  let score = 0;
  for (const answer of answers) {
    const question = questionMap.get(answer.question_id);
    const choices = parseChoices(question.choices);
    if (answer.selected_index >= choices.length) {
      return fail("ANSWER_OUT_OF_RANGE", "ตัวเลือกคำตอบไม่ถูกต้อง", 400);
    }
    if (answer.selected_index === question.correct_index) score += 1;
  }

  // A unique marker lets the conditional answer writes belong only to the
  // request that successfully claims this in-progress attempt.
  const randomFraction = crypto.getRandomValues(new Uint32Array(1))[0].toString().padStart(10, "0");
  const submissionMarker = new Date().toISOString().replace(/(\.\d{3})Z$/, "$1" + randomFraction + "Z");
  const statements = [
    env.DB.prepare(
      `UPDATE user_attempts
          SET status = 'submitted', score = ?, submitted_at = ?
        WHERE id = ? AND user_id = ? AND status = 'in_progress'`
    ).bind(score, submissionMarker, attemptId, auth.session.profile_id)
  ];

  for (const answer of answers) {
    statements.push(env.DB.prepare(
      `INSERT INTO user_answers (attempt_id, question_id, selected_index)
       SELECT ?, ?, ?
        WHERE EXISTS (
          SELECT 1 FROM user_attempts
           WHERE id = ? AND user_id = ? AND status = 'submitted' AND submitted_at = ?
        )
       ON CONFLICT(attempt_id, question_id) DO UPDATE SET
         selected_index = excluded.selected_index,
         answered_at = CURRENT_TIMESTAMP`
    ).bind(
      attemptId, answer.question_id, answer.selected_index,
      attemptId, auth.session.profile_id, submissionMarker
    ));
  }

  // XP and Anti-Repeat history are written in the same D1 batch as the
  // conditional submission claim. Losing concurrent submissions cannot
  // award XP or mark questions as seen under another request's marker.
  statements.push(env.DB.prepare(
    `UPDATE profiles
        SET xp = xp + ?
      WHERE id = ? AND EXISTS (
        SELECT 1 FROM user_attempts
         WHERE id = ? AND user_id = ? AND status = 'submitted' AND submitted_at = ?
      )`
  ).bind(score * 10, auth.session.profile_id, attemptId, auth.session.profile_id, submissionMarker));

  statements.push(env.DB.prepare(
    `INSERT INTO user_seen_questions (profile_id, question_id, seen_at)
     SELECT ?, CAST(value AS INTEGER), ?
       FROM json_each(?)
      WHERE EXISTS (
        SELECT 1 FROM user_attempts
         WHERE id = ? AND user_id = ? AND status = 'submitted' AND submitted_at = ?
      )
     ON CONFLICT(profile_id, question_id) DO NOTHING`
  ).bind(
    auth.session.profile_id,
    submissionMarker,
    JSON.stringify(snapshotIds),
    attemptId,
    auth.session.profile_id,
    submissionMarker
  ));

  const batchResult = await env.DB.batch(statements);
  const claim = batchResult?.[0];
  if (!claim || Number(claim.meta?.changes ?? claim.changes ?? 0) !== 1) {
    const latest = await loadOwnedAttempt(env, attemptId, auth.session.profile_id);
    if (latest?.status === "submitted") {
      return json({ data: { result: await loadResult(env, latest) } });
    }
    return fail("ATTEMPT_SUBMISSION_CONFLICT", "ชุดข้อสอบถูกส่งหรือเปลี่ยนสถานะไปแล้ว", 409);
  }

  const submitted = await loadOwnedAttempt(env, attemptId, auth.session.profile_id);
  return json({ data: { result: await loadResult(env, submitted) } });
}

async function getAttemptResult(env, attemptId, profileId) {
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) {
    return fail("INVALID_ATTEMPT_ID", "รหัสชุดข้อสอบไม่ถูกต้อง", 400);
  }
  const attempt = await loadOwnedAttempt(env, attemptId, profileId);
  if (!attempt) return fail("ATTEMPT_NOT_FOUND", "ไม่พบชุดข้อสอบนี้", 404);
  if (attempt.status !== "submitted" && attempt.status !== "expired") {
    return fail("ATTEMPT_NOT_SUBMITTED", "ยังไม่สามารถดูเฉลยได้ก่อนส่งข้อสอบ", 409);
  }
  return json({ data: { result: await loadResult(env, attempt) } });
}

export async function handleExamEngine(request, env, url) {
  if (env.EXAM_ENGINE_ENABLED !== "true" || env.AUTH_ENABLED !== "true") {
    return fail("EXAM_ENGINE_NOT_ENABLED", "Exam Engine ยังไม่เปิดใช้งานใน Environment นี้", 404);
  }
  try {
    if (request.method === "GET" && url.pathname === "/api/attempts") {
      const session = await getAuthenticatedSession(request, env);
      if (!session) return fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบเพื่อดูประวัติการสอบ", 401);
      return await getAttemptHistory(env, session.profile_id, url);
    }
    const resumeMatch = url.pathname.match(new RegExp("^/api/attempts/([^/]+)$"));
    if (request.method === "GET" && resumeMatch) {
      const session = await getAuthenticatedSession(request, env);
      if (!session) return fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบเพื่อกลับมาทำข้อสอบ", 401);
      return await resumeAttempt(env, decodeURIComponent(resumeMatch[1]), session.profile_id);
    }
    if (request.method === "POST" && url.pathname === "/api/attempts") {
      return await startAttempt(request, env);
    }
    const answersMatch = url.pathname.match(new RegExp("^/api/attempts/([^/]+)/answers$"));
    if (request.method === "PATCH" && answersMatch) {
      return await saveAttemptAnswers(request, env, decodeURIComponent(answersMatch[1]));
    }
    const pauseMatch = url.pathname.match(new RegExp("^/api/attempts/([^/]+)/pause$"));
    if (request.method === "PATCH" && pauseMatch) {
      return await pauseAttempt(request, env, decodeURIComponent(pauseMatch[1]));
    }
    const continueMatch = url.pathname.match(new RegExp("^/api/attempts/([^/]+)/resume$"));
    if (request.method === "POST" && continueMatch) {
      return await continuePausedAttempt(request, env, decodeURIComponent(continueMatch[1]));
    }
    const submitMatch = url.pathname.match(new RegExp("^/api/attempts/([^/]+)/submit$"));
    if (request.method === "POST" && submitMatch) {
      return await submitAttempt(request, env, decodeURIComponent(submitMatch[1]));
    }
    const resultMatch = url.pathname.match(new RegExp("^/api/attempts/([^/]+)/result$"));
    if (request.method === "GET" && resultMatch) {
      const session = await getAuthenticatedSession(request, env);
      if (!session) return fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบก่อนดูผลสอบ", 401);
      return await getAttemptResult(env, decodeURIComponent(resultMatch[1]), session.profile_id);
    }
    return null;
  } catch {
    return fail("INTERNAL_ERROR", "เกิดข้อผิดพลาดในการประมวลผลข้อสอบ", 500);
  }
}
