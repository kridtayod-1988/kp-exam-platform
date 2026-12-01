/* Account API adapter: stats, membership, packages, and payment orders.
   Answers and payment references stay server-side; no secrets live here. */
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
      if (!csrfToken) throw new Error('กรุณาเข้าสู่ระบบก่อนทำรายการ');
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

  async function getStats() {
    return request('/api/stats');
  }

  async function getMembership() {
    return request('/api/membership');
  }

  async function getPackages() {
    return request('/api/payments/packages');
  }

  async function createOrder(packageId, paymentMethod) {
    return request('/api/payments/orders', {
      method: 'POST',
      body: { package_id: packageId, payment_method: paymentMethod }
    });
  }

  async function listOrders(page = 1, limit = 10) {
    return request('/api/payments/orders?page=' + encodeURIComponent(page) + '&limit=' + encodeURIComponent(limit));
  }

  async function claimOrder(orderId, paymentReference) {
    return request('/api/payments/orders/' + encodeURIComponent(orderId) + '/claim', {
      method: 'POST',
      body: { payment_reference: paymentReference }
    });
  }

  async function cancelOrder(orderId) {
    return request('/api/payments/orders/' + encodeURIComponent(orderId) + '/cancel', {
      method: 'POST',
      body: {}
    });
  }

  window.KP_ACCOUNT_API = { getStats, getMembership, getPackages, createOrder, listOrders, claimOrder, cancelOrder };
})();
