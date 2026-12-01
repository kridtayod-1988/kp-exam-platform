/* Admin API adapter. Every mutation is CSRF-protected; the server re-checks
   the admin role on each request, so hiding the UI is not the access control. */
(() => {
  const config = window.KP_CONFIG || {};
  const baseUrl = String(config.apiBaseUrl || '').replace(/\/$/, '');

  async function request(path, options = {}) {
    if (!baseUrl) throw new Error('ยังไม่ได้กำหนด API URL');
    const method = options.method || 'GET';
    const headers = {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    };
    if (method !== 'GET') {
      const csrfToken = window.KP_AUTH?.csrfToken;
      if (!csrfToken) throw new Error('กรุณาเข้าสู่ระบบก่อนจัดการระบบ');
      headers['X-CSRF-Token'] = csrfToken;
    }
    const response = await fetch(baseUrl + path, {
      method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      credentials: 'include'
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = payload.message || payload.error || 'API ตอบกลับ HTTP ' + response.status;
      throw new Error(message);
    }
    return payload.data ?? payload;
  }

  async function listUsers(page = 1, limit = 25) {
    return request('/api/admin/users?page=' + encodeURIComponent(page) + '&limit=' + encodeURIComponent(limit));
  }

  async function updateUserStatus(userId, isActive) {
    return request('/api/admin/users/' + encodeURIComponent(userId) + '/status', {
      method: 'PATCH',
      body: { is_active: Boolean(isActive) }
    });
  }

  async function listQuestions(page = 1, limit = 25, examYearId = null) {
    const yearQuery = examYearId ? '&exam_year_id=' + encodeURIComponent(examYearId) : '';
    return request('/api/admin/questions?page=' + encodeURIComponent(page) + '&limit=' + encodeURIComponent(limit) + yearQuery);
  }

  function questionPayload(value) {
    return {
      exam_year_id: Number(value.exam_year_id),
      subcategory_id: value.subcategory_id || null,
      question_text: value.question_text,
      passage: value.passage || null,
      choices: value.choices,
      correct_index: Number(value.correct_index),
      explanation: value.explanation || null,
      difficulty: value.difficulty || null
    };
  }

  async function createQuestion(value) {
    return request('/api/admin/questions', { method: 'POST', body: questionPayload(value) });
  }

  async function updateQuestion(questionId, value) {
    return request('/api/admin/questions/' + encodeURIComponent(questionId), {
      method: 'PATCH',
      body: questionPayload(value)
    });
  }

  async function updateQuestionStatus(questionId, isActive) {
    return request('/api/admin/questions/' + encodeURIComponent(questionId) + '/status', {
      method: 'PATCH',
      body: { is_active: Boolean(isActive) }
    });
  }

  async function listPayments(page = 1, limit = 25, status = null) {
    const statusQuery = status ? '&status=' + encodeURIComponent(status) : '';
    return request('/api/admin/payments?page=' + encodeURIComponent(page) + '&limit=' + encodeURIComponent(limit) + statusQuery);
  }

  async function confirmPayment(orderId) {
    return request('/api/admin/payments/' + encodeURIComponent(orderId) + '/confirm', { method: 'POST', body: {} });
  }

  async function rejectPayment(orderId, reason) {
    return request('/api/admin/payments/' + encodeURIComponent(orderId) + '/reject', {
      method: 'POST',
      body: { reason: reason || null }
    });
  }

  window.KP_ADMIN_API = { listUsers, updateUserStatus, listQuestions, createQuestion, updateQuestion, updateQuestionStatus, listPayments, confirmPayment, rejectPayment };
})();
