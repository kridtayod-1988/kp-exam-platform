import { verifySessionCsrf } from "./auth.js";
import { requireAdmin } from "./authz.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const fail = (code, message, status = 400) => json({ error: code, message }, status);
const readBody = async request => {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16384) return null;
  try { const value = JSON.parse(raw); return value && typeof value === "object" && !Array.isArray(value) ? value : null; }
  catch { return null; }
};

export async function handleBlueprintAdmin(request, env, url) {
  if (!url.pathname.startsWith("/api/admin/blueprint")) return null;
  if (env.ADMIN_API_ENABLED !== "true" || env.AUTH_ENABLED !== "true") {
    return fail("ADMIN_API_NOT_ENABLED", "Admin API ยังไม่เปิดใช้งาน", 404);
  }
  const access = await requireAdmin(request, env);
  if (!access.ok) return access.response;
  if (request.method !== "GET" && !await verifySessionCsrf(request, env, access.session)) {
    return fail("CSRF_INVALID", "คำขอไม่ผ่านการตรวจสอบความปลอดภัย", 403);
  }

  if (request.method === "GET" && url.pathname === "/api/admin/blueprint") {
    const blueprint = await env.DB.prepare(
      "SELECT * FROM exam_blueprints WHERE id = ? LIMIT 1"
    ).bind("kpor-gpa3-100-v1").first();
    if (!blueprint) return fail("BLUEPRINT_NOT_FOUND", "ไม่พบ Blueprint", 404);
    const sections = await env.DB.prepare(
      `SELECT s.id, s.section_code, s.title, s.sort_order, s.question_count, s.pass_percent,
              COALESCE(SUM(t.question_count), 0) AS topic_allocation,
              COALESCE(SUM(t.approved_count), 0) AS approved_questions,
              COALESCE(SUM(t.pending_count), 0) AS pending_mappings
         FROM exam_blueprint_sections s
         LEFT JOIN (
           SELECT t.section_id, t.id, t.question_count,
                  COUNT(DISTINCT CASE WHEN m.status = 'approved' AND q.is_active = 1 THEN q.id END) AS approved_count,
                  COUNT(DISTINCT CASE WHEN m.status = 'pending' THEN m.id END) AS pending_count
             FROM exam_blueprint_topics t
             LEFT JOIN question_blueprint_mappings m ON m.topic_id = t.id
             LEFT JOIN questions q ON q.id = m.question_id
            GROUP BY t.id, t.section_id, t.question_count
         ) t ON t.section_id = s.id
        WHERE s.blueprint_id = ?
        GROUP BY s.id
        ORDER BY s.sort_order`
    ).bind(blueprint.id).all();
    const topics = await env.DB.prepare(
      `SELECT t.id, t.section_id, s.section_code, t.topic_code, t.title, t.sort_order, t.question_count,
              COUNT(DISTINCT CASE WHEN m.status = 'approved' AND q.is_active = 1 THEN q.id END) AS approved_count,
              COUNT(DISTINCT CASE WHEN m.status = 'pending' THEN m.id END) AS pending_count
         FROM exam_blueprint_topics t
         JOIN exam_blueprint_sections s ON s.id = t.section_id
         LEFT JOIN question_blueprint_mappings m ON m.topic_id = t.id
         LEFT JOIN questions q ON q.id = m.question_id
        WHERE s.blueprint_id = ?
        GROUP BY t.id
        ORDER BY s.sort_order, t.sort_order`
    ).bind(blueprint.id).all();
    return json({ data: { blueprint, sections: sections.results || [], topics: topics.results || [] } });
  }

  if (request.method === "POST" && url.pathname === "/api/admin/blueprint/activate") {
    const blueprint = await env.DB.prepare(
      "SELECT id, total_questions, duration_seconds, status FROM exam_blueprints WHERE id = ? LIMIT 1"
    ).bind("kpor-gpa3-100-v1").first();
    if (!blueprint) return fail("BLUEPRINT_NOT_FOUND", "ไม่พบ Blueprint", 404);
    const readiness = await env.DB.prepare(
      `SELECT t.id, t.title, t.question_count,
              COUNT(DISTINCT CASE WHEN m.status = 'approved' AND q.is_active = 1 THEN q.id END) AS approved_count
         FROM exam_blueprint_topics t
         JOIN exam_blueprint_sections s ON s.id = t.section_id
         LEFT JOIN question_blueprint_mappings m ON m.topic_id = t.id
         LEFT JOIN questions q ON q.id = m.question_id
        WHERE s.blueprint_id = ?
        GROUP BY t.id
        ORDER BY s.sort_order, t.sort_order`
    ).bind(blueprint.id).all();
    const topics = readiness.results || [];
    const shortages = topics.filter(t => Number(t.approved_count) < Number(t.question_count)).map(t => ({
      topic_id: t.id, topic_title: t.title,
      required: Number(t.question_count), approved: Number(t.approved_count)
    }));
    if (topics.length !== 20 || Number(blueprint.total_questions) !== 100 ||
        Number(blueprint.duration_seconds) !== 10800 || shortages.length) {
      return json({ error: "BLUEPRINT_NOT_READY", message: "ยังเปิดใช้ไม่ได้ เพราะข้อสอบที่อนุมัติไม่ครบตาม Blueprint", shortages }, 409);
    }
    await env.DB.prepare(
      "UPDATE exam_blueprints SET status = 'active', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(blueprint.id).run();
    return json({ data: { blueprint_id: blueprint.id, status: "active", approved_topics: topics.length } });
  }

  if (request.method === "GET" && url.pathname === "/api/admin/blueprint/mappings") {
    const topicId = url.searchParams.get("topic_id");
    const status = url.searchParams.get("status") || "pending";
    if (!["pending", "approved", "rejected", "all"].includes(status)) return fail("INVALID_MAPPING_STATUS", "สถานะไม่ถูกต้อง");
    const filters = [];
    const params = [];
    if (topicId) { filters.push("m.topic_id = ?"); params.push(topicId); }
    if (status !== "all") { filters.push("m.status = ?"); params.push(status); }
    const where = filters.length ? "WHERE " + filters.join(" AND ") : "";
    const rows = await env.DB.prepare(
      `SELECT m.id, m.question_id, m.topic_id, m.status, m.review_note, m.created_at,
              q.question_text, q.passage, q.difficulty, t.title AS topic_title
         FROM question_blueprint_mappings m
         JOIN questions q ON q.id = m.question_id
         JOIN exam_blueprint_topics t ON t.id = m.topic_id
         ${where}
        ORDER BY m.created_at DESC, m.id DESC LIMIT 200`
    ).bind(...params).all();
    return json({ data: { mappings: rows.results || [] } });
  }

  if (request.method === "POST" && url.pathname === "/api/admin/blueprint/mappings") {
    const body = await readBody(request);
    if (!body || !Number.isSafeInteger(body.question_id) || body.question_id <= 0 ||
        typeof body.topic_id !== "string" || !/^kpor-t(0[1-9]|1[0-9]|20)$/.test(body.topic_id)) {
      return fail("INVALID_MAPPING", "ต้องระบุ question_id และ topic_id ที่ถูกต้อง");
    }
    const question = await env.DB.prepare("SELECT id FROM questions WHERE id = ? AND is_active = 1").bind(body.question_id).first();
    const topic = await env.DB.prepare("SELECT id FROM exam_blueprint_topics WHERE id = ?").bind(body.topic_id).first();
    if (!question || !topic) return fail("MAPPING_TARGET_NOT_FOUND", "ไม่พบข้อสอบหรือหัวข้อ Blueprint", 404);
    const row = await env.DB.prepare(
      `INSERT INTO question_blueprint_mappings (question_id, topic_id, status, mapped_by)
       VALUES (?, ?, 'pending', ?)
       ON CONFLICT(question_id, topic_id) DO UPDATE SET status = 'pending', mapped_by = excluded.mapped_by,
         reviewed_by = NULL, reviewed_at = NULL, review_note = NULL
       RETURNING id, question_id, topic_id, status`
    ).bind(body.question_id, body.topic_id, access.session.profile_id).first();
    await env.DB.prepare(
      "INSERT INTO question_blueprint_mapping_audit (mapping_id, question_id, topic_id, action, actor_id, note) VALUES (?, ?, ?, 'created', ?, ?)"
    ).bind(row.id, body.question_id, body.topic_id, access.session.profile_id, typeof body.note === "string" ? body.note.slice(0, 500) : null).run();
    return json({ data: { mapping: row } }, 201);
  }

  const match = url.pathname.match(/^\/api\/admin\/blueprint\/mappings\/(\d+)$/);
  if (request.method === "PATCH" && match) {
    const body = await readBody(request);
    if (!body || !["approved", "rejected"].includes(body.status) ||
        (body.review_note != null && (typeof body.review_note !== "string" || body.review_note.length > 500))) {
      return fail("INVALID_MAPPING_REVIEW", "ต้องระบุสถานะ approved หรือ rejected");
    }
    const id = Number(match[1]);
    const existing = await env.DB.prepare("SELECT id, question_id, topic_id FROM question_blueprint_mappings WHERE id = ?").bind(id).first();
    if (!existing) return fail("MAPPING_NOT_FOUND", "ไม่พบรายการจับคู่ข้อสอบ", 404);
    try {
      await env.DB.batch([
        env.DB.prepare(
          `UPDATE question_blueprint_mappings
              SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, review_note = ?
            WHERE id = ?`
        ).bind(body.status, access.session.profile_id, body.review_note ?? null, id),
        env.DB.prepare(
          "INSERT INTO question_blueprint_mapping_audit (mapping_id, question_id, topic_id, action, actor_id, note) VALUES (?, ?, ?, ?, ?, ?)"
        ).bind(id, existing.question_id, existing.topic_id, body.status, access.session.profile_id, body.review_note ?? null)
      ]);
    } catch (error) {
      if (String(error?.message || "").includes("idx_question_blueprint_one_approved_topic")) {
        return fail("QUESTION_ALREADY_MAPPED", "ข้อสอบนี้ได้รับการอนุมัติให้อยู่ในหัวข้ออื่นแล้ว", 409);
      }
      throw error;
    }
    return json({ data: { mapping_id: id, status: body.status } });
  }
  return fail("METHOD_NOT_ALLOWED", "ไม่รองรับคำขอนี้", 405);
}
