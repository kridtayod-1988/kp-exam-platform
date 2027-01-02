(() => {
  const config = window.KP_CONFIG || {};
  const apiBase = String(config.apiBaseUrl || "").replace(/\/$/, "");
  const action = document.getElementById("auth-action");
  const nameNode = document.getElementById("user-name");
  const planNode = document.getElementById("user-plan");
  const avatarNode = document.querySelector(".user-profile .avatar");

  if (!action || !nameNode || !planNode || !avatarNode) return;

  let csrfToken = "";
  let authenticated = false;
  let currentProfile = null;
  let modalMode = "login"; // login | register | forgot | reset

  const backdrop = document.createElement("div");
  backdrop.className = "auth-modal-backdrop";
  backdrop.innerHTML = `
    <div class="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <button type="button" class="auth-modal-close" id="auth-modal-close" aria-label="ปิดหน้าต่าง">×</button>
      <h2 id="auth-modal-title">เข้าสู่ระบบ</h2>
      <p class="auth-sub" id="auth-modal-sub">เข้าสู่ระบบเพื่อบันทึกประวัติการฝึกและผลสอบ</p>
      <div class="auth-tabs" id="auth-tabs">
        <button type="button" class="auth-tab active" data-auth-tab="login">เข้าสู่ระบบ</button>
        <button type="button" class="auth-tab" data-auth-tab="register">สมัครสมาชิก</button>
      </div>
      <div class="auth-msg" id="auth-msg"></div>
      <form class="auth-form" id="auth-form"></form>
      <div id="auth-google-wrap">
        <div class="auth-divider">หรือ</div>
        <button type="button" class="btn-google" id="auth-google-btn">
          <span>G</span><span>เข้าสู่ระบบด้วย Google</span>
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const msgNode = backdrop.querySelector("#auth-msg");
  const formNode = backdrop.querySelector("#auth-form");
  const tabsNode = backdrop.querySelector("#auth-tabs");
  const titleNode = backdrop.querySelector("#auth-modal-title");
  const subNode = backdrop.querySelector("#auth-modal-sub");
  const googleWrap = backdrop.querySelector("#auth-google-wrap");

  function setMsg(text, type = "") {
    msgNode.textContent = text || "";
    msgNode.className = "auth-msg" + (text && type ? " " + type : "");
  }

  function emitChange() {
    window.dispatchEvent(new CustomEvent("kp-auth-changed", {
      detail: { authenticated, profile: currentProfile }
    }));
  }

  function renderGuest() {
    authenticated = false;
    currentProfile = null;
    csrfToken = "";
    nameNode.textContent = "ผู้เยี่ยมชม";
    planNode.textContent = "Guest · ยังไม่ได้เข้าสู่ระบบ";
    avatarNode.textContent = "G";
    action.hidden = false;
    action.textContent = "เข้าสู่ระบบ";
    action.setAttribute("aria-label", "เข้าสู่ระบบหรือสมัครสมาชิก");
    emitChange();
  }

  function renderProfile(profile) {
    authenticated = true;
    currentProfile = profile;
    nameNode.textContent = profile.display_name || profile.email || "สมาชิก";
    planNode.textContent = profile.role === "admin" ? "Admin · เข้าสู่ระบบแล้ว" : "User · เข้าสู่ระบบแล้ว";
    avatarNode.textContent = String(profile.display_name || profile.email || "U").trim().charAt(0).toUpperCase() || "U";
    action.hidden = false;
    action.textContent = "ออกจากระบบ";
    action.setAttribute("aria-label", "ออกจากระบบ");
    emitChange();
  }

  function renderModalForm(prefillToken = "") {
    setMsg("");
    tabsNode.style.display = (modalMode === "login" || modalMode === "register") ? "grid" : "none";
    googleWrap.style.display = (modalMode === "login" || modalMode === "register") ? "block" : "none";
    backdrop.querySelectorAll("[data-auth-tab]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.authTab === modalMode);
    });

    if (modalMode === "login") {
      titleNode.textContent = "เข้าสู่ระบบ";
      subNode.textContent = "เข้าสู่ระบบด้วยอีเมลหรือบัญชี Google";
      formNode.innerHTML = `
        <input type="email" name="email" placeholder="อีเมล" required autocomplete="email">
        <input type="password" name="password" placeholder="รหัสผ่าน" required autocomplete="current-password">
        <div class="auth-row">
          <button type="button" class="text-link" id="go-forgot">ลืมรหัสผ่าน?</button>
        </div>
        <button type="submit" class="btn">เข้าสู่ระบบ</button>
      `;
    } else if (modalMode === "register") {
      titleNode.textContent = "สมัครสมาชิก";
      subNode.textContent = "สร้างบัญชีใหม่เพื่อเริ่มเก็บสถิติการฝึก";
      formNode.innerHTML = `
        <input type="text" name="display_name" placeholder="ชื่อที่แสดง" required autocomplete="name">
        <input type="email" name="email" placeholder="อีเมล" required autocomplete="email">
        <input type="password" name="password" placeholder="รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)" minlength="8" required autocomplete="new-password">
        <button type="submit" class="btn">สมัครสมาชิก</button>
      `;
    } else if (modalMode === "forgot") {
      titleNode.textContent = "ลืมรหัสผ่าน";
      subNode.textContent = "กรอกอีเมลของคุณเพื่อขอรหัสรีเซ็ตรหัสผ่าน";
      formNode.innerHTML = `
        <input type="email" name="email" placeholder="อีเมลที่ใช้สมัคร" required autocomplete="email">
        <button type="submit" class="btn">ขอรหัสรีเซ็ตรหัสผ่าน</button>
        <div class="auth-row">
          <button type="button" class="text-link" id="go-login">กลับไปหน้าเข้าสู่ระบบ</button>
          <button type="button" class="text-link" id="go-reset">มีรหัสยืนยันแล้ว?</button>
        </div>
      `;
    } else {
      titleNode.textContent = "ตั้งรหัสผ่านใหม่";
      subNode.textContent = "กรอกรหัสยืนยันและรหัสผ่านใหม่ของคุณ";
      formNode.innerHTML = `
        <input type="text" name="token" placeholder="รหัสยืนยัน (Reset Token)" value="${prefillToken}" required>
        <input type="password" name="password" placeholder="รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)" minlength="8" required autocomplete="new-password">
        <button type="submit" class="btn">บันทึกรหัสผ่านใหม่</button>
        <div class="auth-row">
          <button type="button" class="text-link" id="go-login">กลับไปหน้าเข้าสู่ระบบ</button>
        </div>
      `;
    }
  }

  function openModal(mode = "login") {
    modalMode = mode;
    renderModalForm();
    backdrop.classList.add("open");
  }

  function closeModal() {
    backdrop.classList.remove("open");
  }

  backdrop.querySelector("#auth-modal-close").addEventListener("click", closeModal);
  backdrop.addEventListener("click", e => { if (e.target === backdrop) closeModal(); });
  backdrop.querySelector("#auth-google-btn").addEventListener("click", () => {
    if (apiBase) window.location.assign(apiBase + "/auth/google/start");
  });
  tabsNode.addEventListener("click", e => {
    const tab = e.target.closest("[data-auth-tab]");
    if (tab) { modalMode = tab.dataset.authTab; renderModalForm(); }
  });
  formNode.addEventListener("click", e => {
    if (e.target.id === "go-forgot") { modalMode = "forgot"; renderModalForm(); }
    if (e.target.id === "go-login") { modalMode = "login"; renderModalForm(); }
    if (e.target.id === "go-reset") { modalMode = "reset"; renderModalForm(); }
  });

  formNode.addEventListener("submit", async e => {
    e.preventDefault();
    if (!apiBase) return setMsg("ยังไม่ได้กำหนด API URL", "error");
    const data = Object.fromEntries(new FormData(formNode).entries());
    const btn = formNode.querySelector("button[type='submit']");
    if (btn) btn.disabled = true;
    setMsg("");

    try {
      const endpoint = modalMode === "login" ? "/api/auth/login"
        : modalMode === "register" ? "/api/auth/register"
        : modalMode === "forgot" ? "/api/auth/forgot-password"
        : "/api/auth/reset-password";
      const res = await fetch(apiBase + endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(data)
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.message || payload.error || "ดำเนินการไม่สำเร็จ");

      if (modalMode === "login" || modalMode === "register") {
        csrfToken = payload.csrf_token || "";
        renderProfile(payload.profile);
        closeModal();
      } else if (modalMode === "forgot") {
        if (payload.reset_token) {
          modalMode = "reset";
          renderModalForm(payload.reset_token);
          setMsg("สร้างรหัสรีเซ็ตแล้ว (โหมดทดสอบ): กรอกรหัสผ่านใหม่ด้านล่าง", "success");
        } else {
          setMsg(payload.message || "ส่งคำขอรีเซ็ตรหัสผ่านแล้ว", "success");
        }
      } else {
        modalMode = "login";
        renderModalForm();
        setMsg(payload.message || "ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว กรุณาเข้าสู่ระบบ", "success");
      }
    } catch (err) {
      setMsg(err.message || "เกิดข้อผิดพลาด", "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  async function loadSession() {
    if (config.authEnabled !== true || !apiBase) {
      action.hidden = true;
      return;
    }

    action.hidden = false;
    action.disabled = true;
    action.textContent = "กำลังตรวจสอบ…";
    try {
      const response = await fetch(apiBase + "/api/auth/session", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (!response.ok) {
        renderGuest();
        return;
      }
      const payload = await response.json();
      if (!payload.authenticated || !payload.profile || !payload.csrf_token) {
        renderGuest();
        return;
      }
      csrfToken = payload.csrf_token;
      renderProfile(payload.profile);
    } catch {
      renderGuest();
    } finally {
      action.disabled = false;
    }
  }

  async function logout() {
    action.disabled = true;
    action.textContent = "กำลังออกจากระบบ…";
    try {
      const response = await fetch(apiBase + "/api/auth/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "X-CSRF-Token": csrfToken
        }
      });
      if (!response.ok) throw new Error("LOGOUT_FAILED");
      renderGuest();
    } catch {
      action.textContent = "ลองออกจากระบบอีกครั้ง";
    } finally {
      action.disabled = false;
    }
  }

  action.addEventListener("click", () => {
    if (!config.authEnabled || !apiBase) return;
    if (authenticated) {
      void logout();
      return;
    }
    openModal("login");
  });

  window.KP_AUTH = {
    get authenticated() { return authenticated; },
    get profile() { return currentProfile; },
    get csrfToken() { return csrfToken; },
    refresh: loadSession,
    openModal,
    loginWithGoogle: () => { if (apiBase) window.location.assign(apiBase + "/auth/google/start"); },
    logout
  };

  void loadSession();
})();
