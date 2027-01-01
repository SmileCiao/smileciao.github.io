/* ===== 云同步：邮箱登录 + 数据多设备同步 =====
   仅在 WorkBuddy 发布的域名下启用（*.app.workbuddy.host）。
   GitHub Pages 等其他域名下自动降级为纯本地模式（不渲染登录入口，接口为 no-op）。 */
(function () {
  "use strict";

  var IS_CLOUD_HOST = /\.app\.workbuddy\.host$/.test(location.hostname);

  var CONFIG = {
    endpoint: "https://study-journal-33396.app.workbuddy.host",
    oauthRelayBaseUrl: "https://www.workbuddy.cn/v2/as/genie-baas/oauth",
    publishableKey: "wbpk_5fE4y5uuZxB62sxK0PGLHw_FXRA20AXZG4aF38gGTAvxhkI61KGpbf2"
  };

  var TABLE = "journal_states";
  var cloud = null;
  var session = null;
  var pendingOtp = null;
  var pushChain = Promise.resolve();
  var countdownTimer = null;
  var syncing = false;

  /* ---------- 对外接口 ---------- */
  window.JCloud = {
    isCloudHost: IS_CLOUD_HOST,
    bootstrap: bootstrap,
    push: pushTrack,
    signOut: signOut,
    refresh: refresh
  };

  /* ---------- 客户端初始化 ---------- */
  function ensureClient() {
    if (cloud) return cloud;
    if (typeof window.WorkBuddyCloud === "undefined") return null;
    try {
      cloud = window.WorkBuddyCloud.createWorkBuddyCloud(CONFIG);
    } catch (error) {
      console.warn("[云同步] 初始化失败", error);
      cloud = null;
    }
    return cloud;
  }

  function signedIn() {
    return Boolean(session);
  }

  /* ---------- 会话 ---------- */
  async function restoreSession() {
    var client = ensureClient();
    if (!client) return;
    try {
      var result = await client.auth.getSession();
      if (result.error || !result.data) {
        session = null;
      } else {
        session = result.data;
      }
    } catch (error) {
      session = null;
    }
    updateUI();
  }

  async function signOut() {
    var client = ensureClient();
    if (client) {
      try { await client.auth.signOut(); } catch (error) { /* 忽略 */ }
    }
    session = null;
    updateUI();
  }

  /* ---------- 邮箱验证码登录 ---------- */
  async function sendCode(email) {
    var client = ensureClient();
    if (!client) return { error: { message: "云服务不可用，请稍后再试。" } };
    try {
      var started = await client.auth.signInWithOtp({ email: email });
      if (started.error) return { error: started.error };
      pendingOtp = started.data; // challenge
      return { ok: true };
    } catch (error) {
      return { error: { message: "发送失败，请检查网络后重试。" } };
    }
  }

  async function verifyCode(code) {
    var client = ensureClient();
    if (!client) return { error: { message: "云服务不可用，请稍后再试。" } };
    if (!pendingOtp) return { error: { message: "请先获取验证码。" } };
    try {
      var done = await pendingOtp.verify({ token: code });
      pendingOtp = null;
      if (done.error) return { error: done.error };
      var result = await client.auth.getSession();
      if (result.error || !result.data) return { error: { message: "登录未完成，请重试。" } };
      session = result.data;
      updateUI();
      return { ok: true };
    } catch (error) {
      return { error: { message: "验证失败，请重试。" } };
    }
  }

  /* ---------- 数据同步 ---------- */
  function hasData(state) {
    if (!state) return false;
    var keys = ["focusSessions", "exams", "journals", "mistakes", "plans", "notes", "goals"];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(state[keys[i]]) && state[keys[i]].length > 0) return true;
    }
    return Boolean(state.timer && state.timer.elapsed > 0);
  }

  async function doPush(track, state) {
    var client = ensureClient();
    if (!client || !signedIn()) return;
    try {
      var found = await client.database
        .from(TABLE)
        .select("id")
        .eq("track", track)
        .maybeSingle();
      if (found.error) throw found.error;
      var payload = { track: track, state: state, updated_at: new Date().toISOString() };
      if (found.data) {
        var updated = await client.database
          .from(TABLE)
          .update({ state: payload.state, updated_at: payload.updated_at })
          .eq("id", found.data.id);
        if (updated.error) throw updated.error;
      } else {
        var inserted = await client.database.from(TABLE).insert(payload);
        if (inserted.error) throw inserted.error;
      }
      setSyncBadge("ok");
    } catch (error) {
      console.warn("[云同步] 保存失败", error);
      setSyncBadge("err");
    }
  }

  function pushTrack(track, state) {
    if (!IS_CLOUD_HOST || !signedIn()) return;
    // 串行队列，避免「先查后写」并发竞态
    pushChain = pushChain.then(function () {
      return doPush(track, state);
    });
  }

  async function pullTrack(track) {
    var client = ensureClient();
    if (!client || !signedIn()) return null;
    try {
      var found = await client.database
        .from(TABLE)
        .select("state")
        .eq("track", track)
        .maybeSingle();
      if (found.error) return null;
      return found.data ? found.data.state : null;
    } catch (error) {
      return null;
    }
  }

  function bootstrap(track, localState, onRemote) {
    if (!IS_CLOUD_HOST) return;
    ensureClient();
    restoreSession().then(function () {
      if (!signedIn()) return;
      pullTrack(track).then(function (remote) {
        if (remote) {
          // 云端为权威，覆盖本地
          onRemote(remote);
        } else if (localState && hasData(localState)) {
          // 首次同步：把本地数据搬上云
          pushTrack(track, localState);
        }
      });
    });
  }

  async function refresh() {
    if (!IS_CLOUD_HOST) return;
    await restoreSession();
    if (!signedIn()) return;
    var track = document.body.dataset.track || "gaokao";
    var remote = await pullTrack(track);
    if (remote && window.__jcloudOnRemote) window.__jcloudOnRemote(remote);
  }

  /* ---------- 登录 UI ---------- */
  function buildUI() {
    var style = document.createElement("style");
    style.textContent = [
      "#jcloud-fab{position:fixed;right:18px;bottom:18px;z-index:9999;width:46px;height:46px;border-radius:50%;border:1px solid rgba(0,0,0,.12);background:#fff;box-shadow:0 4px 16px rgba(0,0,0,.18);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;transition:transform .15s ease}",
      "#jcloud-fab:hover{transform:translateY(-2px)}",
      "#jcloud-fab svg{width:24px;height:24px}",
      "#jcloud-fab .dot{position:absolute;right:2px;top:2px;width:10px;height:10px;border-radius:50%;background:#bbb;border:2px solid #fff}",
      "#jcloud-fab.on .dot{background:#22c55e}",
      "#jcloud-fab.sync .dot{background:#f59e0b}",
      "#jcloud-modal{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.45);display:none;align-items:center;justify-content:center;padding:20px}",
      "#jcloud-modal.open{display:flex}",
      "#jcloud-card{width:100%;max-width:360px;background:#fff;border-radius:16px;padding:26px 24px;box-shadow:0 20px 60px rgba(0,0,0,.3);color:#1a1a1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC','Microsoft YaHei',sans-serif}",
      "#jcloud-card h3{margin:0 0 6px;font-size:18px;font-weight:700}",
      "#jcloud-card .sub{margin:0 0 18px;font-size:13px;color:#888}",
      "#jcloud-card label{display:block;font-size:12px;color:#666;margin:0 0 6px}",
      "#jcloud-card input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #e2e2e2;border-radius:8px;font-size:14px;margin-bottom:12px;outline:none}",
      "#jcloud-card input:focus{border-color:#6366f1}",
      "#jcloud-card .row{display:flex;gap:8px}",
      "#jcloud-card .row input{flex:1}",
      "#jcloud-card button{display:inline-block;padding:10px 14px;border:none;border-radius:8px;font-size:14px;cursor:pointer;background:#6366f1;color:#fff;transition:opacity .15s}",
      "#jcloud-card button:disabled{opacity:.5;cursor:not-allowed}",
      "#jcloud-card button.ghost{background:#f0f0f0;color:#333}",
      "#jcloud-card button.full{width:100%;margin-top:4px}",
      "#jcloud-card .err{color:#dc2626;font-size:12px;margin:8px 0 0;min-height:16px}",
      "#jcloud-card .ok{color:#16a34a;font-size:12px;margin:8px 0 0;min-height:16px}",
      "#jcloud-card .me{display:flex;align-items:center;gap:10px;margin-bottom:16px}",
      "#jcloud-card .me .avatar{width:38px;height:38px;border-radius:50%;background:#eef2ff;color:#6366f1;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px}",
      "#jcloud-card .me .mail{font-size:14px;font-weight:600;word-break:break-all}",
      "#jcloud-card .close{position:absolute;top:14px;right:16px;background:none;border:none;font-size:20px;color:#999;cursor:pointer}",
      "#jcloud-card{position:relative}",
      "#jcloud-card .hint{font-size:12px;color:#999;margin-top:12px;line-height:1.5}"
    ].join("\n");
    document.head.appendChild(style);

    // 悬浮按钮
    var fab = document.createElement("button");
    fab.id = "jcloud-fab";
    fab.type = "button";
    fab.setAttribute("aria-label", "云同步");
    fab.innerHTML = [
      '<svg viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">',
      '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
      "</svg>",
      '<span class="dot"></span>'
    ].join("");
    document.body.appendChild(fab);

    // 弹层
    var modal = document.createElement("div");
    modal.id = "jcloud-modal";
    modal.innerHTML = '<div id="jcloud-card"></div>';
    document.body.appendChild(modal);

    var card = document.getElementById("jcloud-card");
    var emailInput, codeInput, errorEl, countdownBtn;

    function open() {
      renderCard();
      modal.classList.add("open");
    }
    function close() {
      modal.classList.remove("open");
    }

    fab.addEventListener("click", open);
    modal.addEventListener("click", function (event) {
      if (event.target === modal) close();
    });

    function renderCard() {
      if (session) {
        var name = session.user && session.user.email ? session.user.email : "已登录";
        var initial = (name || "你").charAt(0).toUpperCase();
        card.innerHTML = [
          '<button class="close" type="button" aria-label="关闭">×</button>',
          '<h3>云同步</h3>',
          '<div class="me"><div class="avatar">' + initial + '</div><div class="mail">' + escapeText(name) + "</div></div>",
          '<button class="ghost full" type="button" id="jcloud-signout">退出登录</button>',
          '<p class="hint">已登录后，本专题的数据会随每次修改自动同步到云端，换设备登录同一邮箱即可恢复。</p>'
        ].join("");
        var signout = document.getElementById("jcloud-signout");
        signout.addEventListener("click", function () {
          signOut().then(function () { renderCard(); });
        });
      } else {
        card.innerHTML = [
          '<button class="close" type="button" aria-label="关闭">×</button>',
          '<h3>云同步</h3>',
          '<p class="sub">邮箱登录后，学习数据可多设备同步。</p>',
          '<label for="jcloud-email">邮箱</label>',
          '<input id="jcloud-email" type="email" placeholder="you@example.com" autocomplete="email">',
          '<label for="jcloud-code">验证码</label>',
          '<div class="row">',
          '<input id="jcloud-code" type="text" inputmode="numeric" placeholder="6 位验证码" autocomplete="one-time-code">',
          '<button type="button" id="jcloud-send">发送验证码</button>',
          "</div>",
          '<button class="full" type="button" id="jcloud-login">登录</button>',
          '<p class="err"></p>'
        ].join("");
        emailInput = document.getElementById("jcloud-email");
        codeInput = document.getElementById("jcloud-code");
        errorEl = card.querySelector(".err");
        countdownBtn = document.getElementById("jcloud-send");
        var loginBtn = document.getElementById("jcloud-login");

        countdownBtn.addEventListener("click", function () {
          var email = (emailInput.value || "").trim();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setError("请输入正确的邮箱地址。");
            return;
          }
          setError("");
          countdownBtn.disabled = true;
          sendCode(email).then(function (result) {
            if (result.error) {
              setError(result.error.message || "发送失败，请重试。");
              countdownBtn.disabled = false;
              return;
            }
            startCountdown(60);
          });
        });

        loginBtn.addEventListener("click", function () {
          var code = (codeInput.value || "").trim();
          if (!/^\d{6}$/.test(code)) {
            setError("请输入 6 位数字验证码。");
            return;
          }
          setError("");
          loginBtn.disabled = true;
          verifyCode(code).then(function (result) {
            loginBtn.disabled = false;
            if (result.error) {
              setError(result.error.message || "验证失败，请重试。");
              return;
            }
            renderCard();
            // 登录成功后，通知 app.js 拉取云端数据
            syncAfterLogin();
          });
        });
      }

      var closeBtn = card.querySelector(".close");
      if (closeBtn) closeBtn.addEventListener("click", close);
    }

    function setError(message) {
      if (errorEl) errorEl.textContent = message;
    }

    function startCountdown(seconds) {
      clearInterval(countdownTimer);
      var left = seconds;
      countdownBtn.textContent = left + "s";
      countdownTimer = setInterval(function () {
        left--;
        if (left <= 0) {
          clearInterval(countdownTimer);
          countdownBtn.disabled = false;
          countdownBtn.textContent = "重新发送";
        } else {
          countdownBtn.textContent = left + "s";
        }
      }, 1000);
    }

    function syncAfterLogin() {
      var track = document.body.dataset.track || "gaokao";
      pullTrack(track).then(function (remote) {
        if (remote && window.__jcloudOnRemote) {
          window.__jcloudOnRemote(remote);
        } else if (!remote && window.__jcloudOnLocal) {
          // 云端无数据：上传本地
          window.__jcloudOnLocal(track);
        }
      });
    }
  }

  function setSyncBadge(state) {
    var fab = document.getElementById("jcloud-fab");
    if (!fab) return;
    if (state === "ok") {
      fab.classList.add("on");
      fab.classList.remove("sync");
    } else if (state === "err") {
      fab.classList.add("sync");
    }
  }

  function updateUI() {
    var fab = document.getElementById("jcloud-fab");
    if (!fab) return;
    if (session) {
      fab.classList.add("on");
      fab.setAttribute("aria-label", "云同步（已登录）");
    } else {
      fab.classList.remove("on");
      fab.setAttribute("aria-label", "云同步（未登录）");
    }
  }

  function escapeText(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  /* ---------- 启动 ---------- */
  if (IS_CLOUD_HOST) {
    buildUI();
    restoreSession();
  }
})();
