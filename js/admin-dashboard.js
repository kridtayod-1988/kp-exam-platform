(() => {
  const nav = document.getElementById("main-nav");
  const root = document.getElementById("view-container");
  const title = document.getElementById("page-title");
  const cfg = window.KP_CONFIG || {};
  const apiBase = String(cfg.apiBaseUrl || "").replace(/\/$/, "");
  if (!nav || !root || !title) return;

  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
  const state = { users: [], questions: [], activeTab: "overview", loading: false, error: "" };

  function notify(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    window.setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function isAdmin() {
    return Boolean(window.KP_AUTH?.authenticated && window.KP_AUTH?.profile?.role === "admin");
  }

  async function api(path, options = {}) {
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    if (options.body) headers["Content-Type"] = "application/json";
    if (options.method && options.method !== "GET") {
      const csrf = window.KP_AUTH?.csrfToken;
      if (!csrf) throw new Error("ไม่พบ CSRF token กรุณาเข้าสู่ระบบใหม่");
      headers["X-CSRF-Token"] = csrf;
    }
    const response = await fetch(apiBase + path, {
      credentials: "include", cache: "no-store", ...options, headers
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || payload.error || "เรียกใช้งาน Admin API ไม่สำเร็จ (" + response.status + ")");
    return payload;
  }

  function shell(content) {
    return `<div class="admin-toolbar"><div><div class="eyebrow">ADMINISTRATION / STAGING</div><h2 style="font-size:18px;margin:4px 0">ศูนย์จัดการ KP-EXAM</h2><p class="muted" style="font-size:10px;margin:0">จัดการสมาชิกและคลังข้อสอบผ่าน API ที่ตรวจสิทธิ์ Admin</p></div><span class="badge">Admin access</span></div>
      <div class="admin-tabs" role="tablist" aria-label="เมนูจัดการระบบ">
        <button class="admin-tab ${state.activeTab==="overview"?"active":""}" data-admin-tab="overview">ภาพรวม</button>
        <button class="admin-tab ${state.activeTab==="users"?"active":""}" data-admin-tab="users">สมาชิก</button>
        <button class="admin-tab ${state.activeTab==="questions"?"active":""}" data-admin-tab="questions">คลังข้อสอบ</button>
      </div>${content}`;
  }

  function renderOverview() {
    const active = state.users.filter(user => Number(user.is_active) === 1 || user.is_active === true).length;
    return shell(`<div class="admin-kpis">
      <article class="admin-kpi"><span>สมาชิกทั้งหมด (หน้าแรก)</span><strong>${state.users.length}</strong></article>
      <article class="admin-kpi"><span>บัญชีที่เปิดใช้งาน</span><strong>${active}</strong></article>
      <article class="admin-kpi"><span>ข้อสอบที่โหลดได้</span><strong>${state.questions.length}</strong></article>
      <article class="admin-kpi"><span>สิทธิ์การจัดการ</span><strong style="font-size:17px">Admin</strong></article>
    </div>
    <div class="panel"><div class="panel-head"><div><h3>การจัดการด่วน</h3><p>เลือกโมดูลเพื่อดูข้อมูลจากฐานข้อมูล</p></div></div>
      <div class="quick-grid" style="margin-top:14px">
        <article class="feature"><div class="feature-icon">♙</div><h3>จัดการสมาชิก</h3><p>ตรวจสอบบัญชี บทบาท และสถานะการใช้งาน</p><button class="btn" data-admin-tab="users">เปิดสมาชิก</button></article>
        <article class="feature"><div class="feature-icon">▤</div><h3>จัดการคลังข้อสอบ</h3><p>ตรวจสอบรายการข้อสอบและปีสอบที่ผูกอยู่</p><button class="btn soft" data-admin-tab="questions">เปิดคลังข้อสอบ</button></article>
        <article class="feature"><div class="feature-icon">◉</div><h3>ความปลอดภัย</h3><p>ทุกคำสั่งเขียนข้อมูลต้องผ่าน Admin authorization และ CSRF validation ฝั่ง API</p><span class="badge">Server enforced</span></article>
      </div>
    </div>`);
  }

  function renderUsers() {
    const rows = state.users.map(user => {
      const enabled = Number(user.is_active) === 1 || user.is_active === true;
      return `<tr><td><strong>${esc(user.display_name || "—")}</strong><br><span class="muted">${esc(user.email)}</span></td>
        <td>${esc(user.role)}</td><td><span class="admin-status ${enabled?"":"off"}">${enabled?"ใช้งาน":"ระงับ"}</span></td>
        <td>${esc(user.verification_status || "—")}</td><td><div class="admin-actions"><button class="btn ${enabled?"outline":"soft"} small" data-user-status="${esc(user.id)}" data-next-status="${enabled?"false":"true"}">${enabled?"ระงับบัญชี":"เปิดบัญชี"}</button></div></td></tr>`;
    }).join("");
    return shell(`<section class="panel"><div class="panel-head"><div><h3>สมาชิกในระบบ</h3><p>แสดงสมาชิกหน้าแรกไม่เกิน 100 รายการ</p></div><button class="btn soft small" data-admin-refresh>รีเฟรช</button></div>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>สมาชิก</th><th>บทบาท</th><th>สถานะ</th><th>การยืนยัน</th><th>การดำเนินการ</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="admin-empty">ยังไม่มีข้อมูลสมาชิก</td></tr>'}</tbody></table></div></section>`);
  }

  function renderQuestions() {
    const rows = state.questions.map(question => `<tr><td>#${esc(question.id)}</td><td>${esc(question.year_be || question.exam_year_id)}</td><td>${esc(question.question_text).slice(0,150)}${String(question.question_text||"").length>150?"…":""}</td><td>${esc(question.difficulty || "—")}</td><td><span class="admin-status ${Number(question.is_active)===0?"off":""}">${Number(question.is_active)===0?"ปิด":"ใช้งาน"}</span></td></tr>`).join("");
    return shell(`<section class="panel"><div class="panel-head"><div><h3>คลังข้อสอบ</h3><p>รายการข้อสอบจาก Admin API · แสดงสูงสุด 100 รายการ</p></div><button class="btn soft small" data-admin-refresh>รีเฟรช</button></div>
      <div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>ID</th><th>ปีสอบ</th><th>คำถาม</th><th>ระดับ</th><th>สถานะ</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="admin-empty">ยังไม่มีข้อมูลข้อสอบ</td></tr>'}</tbody></table></div></section>`);
  }

  function render() {
    if (!isAdmin()) {
      title.textContent = "จัดการระบบ";
      root.innerHTML = '<section class="panel"><div class="admin-empty">หน้านี้สงวนไว้สำหรับผู้ดูแลระบบ กรุณาเข้าสู่ระบบด้วยบัญชี Admin</div></section>';
      return;
    }
    title.textContent = "จัดการระบบ";
    const view = state.activeTab === "users" ? renderUsers() : state.activeTab === "questions" ? renderQuestions() : renderOverview();
    root.innerHTML = view + (state.error ? '<div class="admin-error">' + esc(state.error) + '</div>' : "");
  }

  async function loadData() {
    if (!isAdmin() || state.loading) return;
    state.loading = true;
    state.error = "";
    render();
    try {
      const [users, questions] = await Promise.all([
        api("/api/admin/users?page=1&limit=100"),
        api("/api/admin/questions?page=1&limit=100")
      ]);
      state.users = users.data?.users || [];
      state.questions = questions.data?.questions || [];
    } catch (error) {
      state.error = error.message;
    } finally {
      state.loading = false;
      render();
    }
  }

  function openDashboard() {
    if (!isAdmin()) return render();
    state.activeTab = "overview";
    loadData();
  }

  nav.addEventListener("click", event => {
    const button = event.target.closest('[data-view="admin"]');
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!isAdmin()) return render();
    openDashboard();
  }, true);

  root.addEventListener("click", async event => {
    const tab = event.target.closest("[data-admin-tab]");
    if (tab && root.querySelector(".admin-toolbar")) {
      state.activeTab = tab.dataset.adminTab;
      render();
      return;
    }
    if (event.target.closest("[data-admin-refresh]")) {
      await loadData();
      return;
    }
    const statusButton = event.target.closest("[data-user-status]");
    if (statusButton) {
      const enabled = statusButton.dataset.nextStatus === "true";
      if (!window.confirm((enabled ? "เปิดใช้งาน" : "ระงับ") + "บัญชีนี้หรือไม่?")) return;
      statusButton.disabled = true;
      try {
        await api("/api/admin/users/" + encodeURIComponent(statusButton.dataset.userStatus) + "/status", {
          method: "PATCH", body: JSON.stringify({ is_active: enabled })
        });
        notify("ปรับสถานะบัญชีเรียบร้อย");
        await loadData();
      } catch (error) {
        notify(error.message);
        statusButton.disabled = false;
      }
    }
  });

  window.addEventListener("kp-auth-updated", event => {
    const profile = event.detail?.profile;
    const adminNav = document.getElementById("admin-nav-item");
    if (adminNav) adminNav.hidden = !profile || profile.role !== "admin";
    if (!profile || profile.role !== "admin") {
      state.users = [];
      state.questions = [];
      state.activeTab = "overview";
    }
  });

  window.KP_ADMIN_DASHBOARD = { open: openDashboard, reload: loadData };
})();