import { getAuthenticatedSession } from "./auth.js";
import { premiumActive } from "./payments.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  }
});

const fail = (code, message, status) => json({ error: code, message }, status);

const COMPLETED = "a.status IN ('submitted', 'expired')";

// Bounded per-completed-attempt practice time: elapsed wall clock capped by
// the server-enforced time limit for timed modes, never negative.
const PRACTICE_SECONDS = `MAX(0, CASE
  WHEN a.time_limit_seconds IS NULL
    THEN CAST(strftime('%s', a.submitted_at) - strftime('%s', a.started_at) AS INTEGER)
  ELSE MIN(
    CAST(strftime('%s', a.submitted_at) - strftime('%s', a.started_at) AS INTEGER),
    a.time_limit_seconds
  )
END)`;

async function getSummary(env, profileId) {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS total_attempts,
            COUNT(CASE WHEN ${COMPLETED} THEN 1 END) AS completed_count,
            ROUND(AVG(CASE WHEN ${COMPLETED} THEN a.score * 100.0 / a.question_count END), 2) AS average_percentage,
            MAX(CASE WHEN ${COMPLETED} THEN ROUND(a.score * 100.0 / a.question_count, 2) END) AS best_percentage,
            COALESCE(SUM(CASE WHEN ${COMPLETED} THEN ${PRACTICE_SECONDS} END), 0) AS practice_seconds,
            COALESCE(SUM(CASE WHEN ${COMPLETED} THEN a.score END), 0) AS total_correct
       FROM user_attempts a
      WHERE a.user_id = ?`
  ).bind(profileId).first();
  return {
    total_attempts: Number(row?.total_attempts || 0),
    completed_count: Number(row?.completed_count || 0),
    average_percentage: row?.average_percentage == null ? null : Number(row.average_percentage),
    best_percentage: row?.best_percentage == null ? null : Number(row.best_percentage),
    practice_seconds: Number(row?.practice_seconds || 0),
    total_correct: Number(row?.total_correct || 0)
  };
}

async function getPerMode(env, profileId) {
  const result = await env.DB.prepare(
    `SELECT a.mode,
            COUNT(*) AS completed_count,
            ROUND(AVG(a.score * 100.0 / a.question_count), 2) AS average_percentage
       FROM user_attempts a
      WHERE a.user_id = ? AND ${COMPLETED}
      GROUP BY a.mode
      ORDER BY completed_count DESC`
  ).bind(profileId).all();
  return (result.results || []).map(row => ({
    mode: row.mode,
    completed_count: Number(row.completed_count || 0),
    average_percentage: row.average_percentage == null ? null : Number(row.average_percentage)
  }));
}

async function getPerGroup(env, profileId) {
  const result = await env.DB.prepare(
    `SELECT sg.id, sg.name,
            COUNT(ua.id) AS answered_count,
            SUM(CASE WHEN ua.selected_index = q.correct_index THEN 1 ELSE 0 END) AS correct_count
       FROM user_answers ua
       INNER JOIN user_attempts a ON a.id = ua.attempt_id
       INNER JOIN questions q ON q.id = ua.question_id
       INNER JOIN subcategories sc ON sc.id = q.subcategory_id
       INNER JOIN subject_groups sg ON sg.id = sc.subject_group_id
      WHERE a.user_id = ? AND ${COMPLETED}
      GROUP BY sg.id, sg.name
      ORDER BY answered_count DESC`
  ).bind(profileId).all();
  return (result.results || []).map(row => ({
    group_id: row.id,
    group_name: row.name,
    answered_count: Number(row.answered_count || 0),
    correct_count: Number(row.correct_count || 0),
    percentage: Number(row.answered_count || 0)
      ? Math.round((Number(row.correct_count || 0) / Number(row.answered_count || 0)) * 10000) / 100
      : null
  }));
}

async function getWeakestSubjects(env, profileId) {
  const result = await env.DB.prepare(
    `SELECT sc.id, sc.name,
            COUNT(ua.id) AS answered_count,
            SUM(CASE WHEN ua.selected_index = q.correct_index THEN 1 ELSE 0 END) AS correct_count
       FROM user_answers ua
       INNER JOIN user_attempts a ON a.id = ua.attempt_id
       INNER JOIN questions q ON q.id = ua.question_id
       INNER JOIN subcategories sc ON sc.id = q.subcategory_id
      WHERE a.user_id = ? AND ${COMPLETED}
      GROUP BY sc.id, sc.name
      HAVING COUNT(ua.id) >= 5
      ORDER BY (SUM(CASE WHEN ua.selected_index = q.correct_index THEN 1 ELSE 0 END) * 1.0 / COUNT(ua.id)) ASC,
               answered_count DESC
      LIMIT 5`
  ).bind(profileId).all();
  return (result.results || []).map(row => ({
    subject_id: row.id,
    subject_name: row.name,
    answered_count: Number(row.answered_count || 0),
    correct_count: Number(row.correct_count || 0),
    percentage: Math.round((Number(row.correct_count || 0) / Number(row.answered_count || 0)) * 10000) / 100
  }));
}

async function getTrend(env, profileId) {
  const result = await env.DB.prepare(
    `SELECT a.id, a.mode, a.score, a.question_count,
            ROUND(a.score * 100.0 / a.question_count, 2) AS percentage,
            a.submitted_at, ey.year_be,
            CASE WHEN a.mode = 'full_simulation' THEN 'รวมข้อสอบหลายปี' ELSE ey.label END AS exam_year_label
       FROM user_attempts a
       LEFT JOIN exam_years ey ON ey.id = a.exam_year_id
      WHERE a.user_id = ? AND ${COMPLETED}
      ORDER BY a.submitted_at DESC, a.id DESC
      LIMIT 10`
  ).bind(profileId).all();
  return (result.results || []).reverse().map(row => ({
    attempt_id: row.id,
    mode: row.mode,
    score: Number(row.score || 0),
    question_count: Number(row.question_count || 0),
    percentage: row.percentage == null ? null : Number(row.percentage),
    exam_year_label: row.exam_year_label || null,
    submitted_at: row.submitted_at
  }));
}

async function getStats(env, session) {
  const [summary, perMode, perGroup, weakest, trend, profile] = await Promise.all([
    getSummary(env, session.profile_id),
    getPerMode(env, session.profile_id),
    getPerGroup(env, session.profile_id),
    getWeakestSubjects(env, session.profile_id),
    getTrend(env, session.profile_id),
    env.DB.prepare(
      "SELECT xp, level, plan, premium_until FROM profiles WHERE id = ? LIMIT 1"
    ).bind(session.profile_id).first()
  ]);

  return json({ data: {
    summary,
    per_mode: perMode,
    per_group: perGroup,
    weakest_subjects: weakest,
    trend,
    profile: {
      xp: Number(profile?.xp || 0),
      level: Number(profile?.level || 1),
      plan: profile?.plan || "free",
      is_premium: premiumActive(profile)
    }
  } });
}

export async function handleStats(request, env, url) {
  if (env.AUTH_ENABLED !== "true") {
    return fail("STATS_NOT_ENABLED", "ระบบสถิติยังไม่เปิดใช้งานใน Environment นี้", 404);
  }
  try {
    if (request.method === "GET" && url.pathname === "/api/stats") {
      const session = await getAuthenticatedSession(request, env);
      if (!session) return fail("UNAUTHENTICATED", "กรุณาเข้าสู่ระบบเพื่อดูสถิติการฝึก", 401);
      return await getStats(env, session);
    }
    return null;
  } catch {
    return fail("INTERNAL_ERROR", "เกิดข้อผิดพลาดในการประมวลผลสถิติ", 500);
  }
}
