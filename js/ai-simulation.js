/* Isolated AI-generated full simulation adapter. Never calls the general practice bank API. */
(() => {
  const config = window.KP_CONFIG || {};
  const baseUrl = String(config.apiBaseUrl || "").replace(/\/$/, "");

  async function request(path, options = {}) {
    if (!baseUrl) throw new Error("ยังไม่ได้กำหนด API URL");
    const method = options.method || "GET";
    const headers = { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}) };
    if (method !== "GET") {
      const csrf = window.KP_AUTH?.csrfToken;
      if (!csrf) throw new Error("กรุณาเข้าสู่ระบบก่อนทำสนามจำลอง");
      headers["X-CSRF-Token"] = csrf;
    }
    const response = await fetch(baseUrl + path, {
      method, headers, credentials: "include", cache: "no-store",
      ...(options.body ? { body: JSON.stringify(options.body) } : {})
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.message || payload.error || "API ตอบกลับ HTTP " + response.status);
      error.code = payload.error || "API_ERROR";
      error.status = response.status;
      throw error;
    }
    return payload.data ?? payload;
  }

  function isoUtc(value) {
    if (!value) return null;
    const text = String(value);
    return /Z$|[+-]\d\d:\d\d$/.test(text) ? text : text.replace(" ", "T") + "Z";
  }

  function normalize(data) {
    const attempt = data.attempt || {};
    const questions = (data.questions || []).map(q => ({
      id: q.id,
      questionText: q.question_text,
      passage: q.passage || "",
      choices: Array.isArray(q.choices) ? q.choices : [],
      subject: q.subject_name || "",
      subjectGroup: q.subject_group_name || "",
      subjectGroupId: q.subject_group_id || "",
      selectedIndex: q.selected_index ?? null
    }));
    if (!attempt.id || questions.length !== 100) throw new Error("ข้อมูลสนามจำลอง AI ไม่ครบ 100 ข้อ");
    return {
      id: attempt.id,
      mode: "ai_full_simulation",
      startedAt: isoUtc(attempt.started_at),
      deadlineAt: isoUtc(attempt.deadline_at),
      timeLimitSeconds: 10800,
      status: attempt.status || "in_progress",
      remainingSeconds: attempt.remaining_seconds ?? null,
      questions
    };
  }

  async function startAttempt() {
    return normalize(await request("/api/ai-simulations", { method: "POST", body: {} }));
  }

  async function resumeAttempt(id) {
    return normalize(await request("/api/ai-simulations/" + encodeURIComponent(id)));
  }

  async function getActiveAttempt() {
    try { return normalize(await request("/api/ai-simulations/active")); }
    catch (error) {
      if (error.code === "ACTIVE_SIMULATION_NOT_FOUND") return null;
      throw error;
    }
  }

  function normalizeAnswers(answers) {
    return answers.map(answer => ({
      question_id: answer.questionId,
      selected_index: answer.selectedIndex
    }));
  }

  async function saveAnswers(id, answers) {
    return request("/api/ai-simulations/" + encodeURIComponent(id) + "/answers", {
      method: "PATCH", body: { answers: normalizeAnswers(answers) }
    });
  }

  async function pauseAttempt(id) {
    const data = await request("/api/ai-simulations/" + encodeURIComponent(id) + "/pause", {
      method: "PATCH", body: {}
    });
    return { remaining_seconds: data.attempt?.remaining_seconds };
  }

  async function continueAttempt(id) {
    await request("/api/ai-simulations/" + encodeURIComponent(id) + "/resume", {
      method: "POST", body: {}
    });
    return resumeAttempt(id);
  }

  async function submitAttempt(id, answers) {
    // Flush the final answer set before the server closes the attempt.
    await saveAnswers(id, answers);
    const data = await request("/api/ai-simulations/" + encodeURIComponent(id) + "/submit", {
      method: "POST", body: {}
    });
    const attempt = data.attempt || {};
    const score = Number(attempt.score || 0);
    return { result: {
      score,
      total: 100,
      percentage: score,
      status: attempt.status
    } };
  }

  async function getAvailability() {
    return request("/api/ai-simulations/availability");
  }

  async function getHistory({ page = 1, limit = 20 } = {}) {
    return request("/api/ai-simulations/history?page=" + encodeURIComponent(page) +
      "&limit=" + encodeURIComponent(limit));
  }

  window.KP_AI_SIMULATION = {
    startAttempt, resumeAttempt, getActiveAttempt,
    saveAnswers, pauseAttempt, continueAttempt, submitAttempt,
    getAvailability, getHistory
  };
})();
