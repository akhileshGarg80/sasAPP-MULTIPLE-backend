export function buildStandaloneHtmlDemo(authServerUrl: string, clientId: string): string {
  const cleanServer = authServerUrl.replace(/\/+$/, '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>External Site Demo — VanguardAuth OAuth 2.0 + PKCE</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 48px 20px; }
    .card { max-width: 660px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px; box-shadow: 0 4px 24px -8px rgba(15, 23, 42, 0.08); }
    .eyebrow { font-size: 12px; font-weight: 600; color: #2563eb; margin-bottom: 6px; }
    h1 { font-size: 22px; font-weight: 700; margin: 0 0 8px; letter-spacing: -0.02em; }
    p { font-size: 14px; color: #475569; line-height: 1.55; margin: 0 0 16px; }
    .meta { font-size: 12px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px 14px; border-radius: 10px; margin: 16px 0; word-break: break-all; line-height: 1.65; color: #334155; }
    button { background: #2563eb; color: #ffffff; border: 0; padding: 11px 18px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; transition: background 0.15s ease; }
    button:hover { background: #1d4ed8; }
    button.secondary { background: #0f172a; padding: 8px 14px; font-size: 13px; }
    button.secondary:hover { background: #1e293b; }
    .err { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 12px 14px; border-radius: 10px; font-size: 13px; margin-top: 14px; }
    .ok { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 10px 14px; border-radius: 10px; font-size: 13px; margin-top: 14px; font-weight: 500; }

    /* Logged-in User Profile Card */
    .user-box { margin-top: 20px; border: 1px solid #e2e8f0; border-radius: 14px; background: #f8fafc; overflow: hidden; }
    .user-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px; background: #ffffff; border-bottom: 1px solid #e2e8f0; flex-wrap: wrap; }
    .user-identity { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .avatar { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; border: 2px solid #e2e8f0; background: #eff6ff; flex-shrink: 0; }
    .avatar-fallback { width: 56px; height: 56px; border-radius: 50%; background: #2563eb; color: #ffffff; font-size: 20px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .user-name { font-size: 18px; font-weight: 700; color: #0f172a; margin: 0; }
    .user-email { font-size: 13px; color: #475569; margin-top: 2px; word-break: break-all; }
    .user-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; padding: 18px 20px; }
    .field-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; }
    .field-value { font-size: 13px; font-weight: 600; color: #0f172a; margin-top: 3px; word-break: break-all; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .verified-yes { color: #047857; }
    .verified-no { color: #b45309; }

    details { margin-top: 16px; }
    summary { font-size: 12px; font-weight: 600; color: #475569; cursor: pointer; user-select: none; }
    pre { background: #0f172a; color: #e2e8f0; padding: 14px; border-radius: 10px; font-size: 12px; overflow-x: auto; margin-top: 10px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="eyebrow">External Website Integration · OAuth 2.0 + PKCE</div>
    <h1>My External Website</h1>
    <p id="intro-text">Deploy this HTML file anywhere (Vercel, Netlify, GitHub Pages, or localhost) without editing the code. Click below to sign in securely via VanguardAuth.</p>

    <div id="actions">
      <button id="login-btn">Login with VanguardAuth</button>
    </div>

    <div id="error-box" class="err" style="display:none;"></div>
    <div id="status-box" class="ok" style="display:none;"></div>

    <!-- Clean Authenticated User Box -->
    <div id="user-box" class="user-box" style="display:none;">
      <div class="user-header">
        <div class="user-identity">
          <img id="user-avatar" class="avatar" alt="Profile Picture" referrerpolicy="no-referrer" style="display:none;" />
          <div id="user-avatar-fallback" class="avatar-fallback" style="display:none;"></div>
          <div>
            <h2 id="user-name" class="user-name"></h2>
            <div id="user-email" class="user-email"></div>
          </div>
        </div>
        <button id="logout-btn" class="secondary">Sign Out</button>
      </div>
      <div class="user-grid">
        <div>
          <div class="field-label">Email Status</div>
          <div id="user-verified" class="field-value"></div>
        </div>
        <div>
          <div class="field-label">Account Role</div>
          <div id="user-role" class="field-value"></div>
        </div>
        <div>
          <div class="field-label">User ID (sub)</div>
          <div id="user-sub" class="field-value"></div>
        </div>
        <div>
          <div class="field-label">Last Updated</div>
          <div id="user-updated" class="field-value"></div>
        </div>
      </div>
    </div>

    <details id="tech-details" style="display:none;">
      <summary>View Raw OAuth UserInfo &amp; RS256 ID Token Claims</summary>
      <pre id="userinfo-json"></pre>
      <pre id="idtoken-json"></pre>
    </details>

    <details style="margin-top: 18px;">
      <summary>Connection Settings (Auth Server &amp; Client ID)</summary>
      <div class="meta">
        Auth Server: <strong>${cleanServer}</strong><br />
        Client ID: <strong>${clientId}</strong><br />
        Current Page URL: <strong id="current-uri"></strong>
      </div>
    </details>
  </div>

  <script>
    const AUTH_SERVER = '${cleanServer}';
    const CLIENT_ID = '${clientId}';
    const REDIRECT_URI = window.location.origin + window.location.pathname;
    document.getElementById('current-uri').textContent =
      window.location.protocol === 'file:' ? window.location.href : REDIRECT_URI;

    function base64Url(bytes) {
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
    }

    function randomString(len) {
      const arr = new Uint8Array(len);
      crypto.getRandomValues(arr);
      return base64Url(arr);
    }

    async function sha256Challenge(verifier) {
      const data = new TextEncoder().encode(verifier);
      const hash = await crypto.subtle.digest('SHA-256', data);
      return base64Url(new Uint8Array(hash));
    }

    function decodeJwt(jwt) {
      const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(part.padEnd(part.length + (4 - part.length % 4) % 4, '=')));
    }

    function showError(msg) {
      const box = document.getElementById('error-box');
      box.style.display = 'block';
      box.textContent = msg;
    }

    function isSafeHttpUrl(url) {
      try {
        const u = new URL(url);
        return u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        return false;
      }
    }

    function renderLoggedIn(userInfo, idClaims) {
      const displayName = userInfo.name || idClaims.name || 'Authenticated User';
      const email = userInfo.email || idClaims.email || '';

      const statusBox = document.getElementById('status-box');
      statusBox.style.display = 'block';
      statusBox.textContent = 'Login Successful! Welcome back, ' + displayName + '.';

      document.getElementById('login-btn').style.display = 'none';
      document.getElementById('intro-text').textContent = 'Your session is active via VanguardAuth OAuth 2.0 + PKCE.';

      document.getElementById('user-box').style.display = 'block';
      document.getElementById('user-name').textContent = displayName;
      document.getElementById('user-email').textContent = email;

      const verifiedEl = document.getElementById('user-verified');
      const isVerified = Boolean(userInfo.email_verified ?? idClaims.email_verified);
      verifiedEl.textContent = isVerified ? 'Verified' : 'Unverified';
      verifiedEl.className = 'field-value ' + (isVerified ? 'verified-yes' : 'verified-no');

      document.getElementById('user-role').textContent = userInfo.role || idClaims.role || 'user';
      document.getElementById('user-sub').textContent = userInfo.sub || idClaims.sub || '-';
      document.getElementById('user-updated').textContent = userInfo.updated_at
        ? new Date(userInfo.updated_at * 1000).toLocaleString()
        : new Date().toLocaleString();

      const avatarImg = document.getElementById('user-avatar');
      const avatarFallback = document.getElementById('user-avatar-fallback');
      if (userInfo.picture && isSafeHttpUrl(userInfo.picture)) {
        avatarImg.src = userInfo.picture;
        avatarImg.style.display = 'block';
        avatarFallback.style.display = 'none';
        avatarImg.onerror = function () {
          avatarImg.style.display = 'none';
          avatarFallback.textContent = displayName.slice(0, 2).toUpperCase();
          avatarFallback.style.display = 'flex';
        };
      } else {
        avatarImg.style.display = 'none';
        avatarFallback.textContent = displayName.slice(0, 2).toUpperCase();
        avatarFallback.style.display = 'flex';
      }

      document.getElementById('tech-details').style.display = 'block';
      document.getElementById('userinfo-json').textContent = JSON.stringify(userInfo, null, 2);
      document.getElementById('idtoken-json').textContent = JSON.stringify(idClaims, null, 2);
    }

    if (window.location.protocol === 'file:') {
      showError('Please open this HTML file via an HTTP/HTTPS server (e.g. Live Server http://localhost:5500 or Vercel) instead of file://.');
    }

    document.getElementById('login-btn').addEventListener('click', async () => {
      if (window.location.protocol === 'file:') {
        showError('OAuth redirects require http:// or https:// (use VS Code Live Server, npx serve, or Vercel).');
        return;
      }
      const verifier = randomString(32);
      const challenge = await sha256Challenge(verifier);
      const state = randomString(16);
      const nonce = randomString(16);

      const verifierKey = 'vg_verifier_' + CLIENT_ID;
      const stateKey = 'vg_state_' + CLIENT_ID;
      try {
        localStorage.setItem(verifierKey, verifier);
        localStorage.setItem(stateKey, state);
      } catch {}
      sessionStorage.setItem('vg_verifier', verifier);
      sessionStorage.setItem('vg_state', state);

      const url = new URL(AUTH_SERVER + '/oauth/authorize');
      url.searchParams.set('client_id', CLIENT_ID);
      url.searchParams.set('redirect_uri', REDIRECT_URI);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', 'openid profile email');
      url.searchParams.set('state', state);
      url.searchParams.set('nonce', nonce);
      url.searchParams.set('code_challenge', challenge);
      url.searchParams.set('code_challenge_method', 'S256');
      window.location.assign(url.toString());
    });

    document.getElementById('logout-btn').addEventListener('click', async () => {
      const rt = sessionStorage.getItem('vg_refresh_token');
      if (rt) {
        await fetch(AUTH_SERVER + '/api/v1/oauth/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: rt }),
        }).catch(() => {});
      }
      sessionStorage.clear();
      try {
        localStorage.removeItem('vg_verifier_' + CLIENT_ID);
        localStorage.removeItem('vg_state_' + CLIENT_ID);
      } catch {}
      window.location.replace(REDIRECT_URI);
    });

    (async function handleCallbackOrSession() {
      const params = new URLSearchParams(window.location.search);
      const oauthError = params.get('error');
      if (oauthError) {
        showError(params.get('error_description') || oauthError);
        return;
      }

      const code = params.get('code');
      const state = params.get('state');
      if (!code) {
        const savedUser = sessionStorage.getItem('vg_user_info');
        const savedClaims = sessionStorage.getItem('vg_id_claims');
        if (savedUser && savedClaims) {
          renderLoggedIn(JSON.parse(savedUser), JSON.parse(savedClaims));
        }
        return;
      }

      const expectedState =
        sessionStorage.getItem('vg_state') ||
        (function () { try { return localStorage.getItem('vg_state_' + CLIENT_ID); } catch { return null; } })();
      const verifier =
        sessionStorage.getItem('vg_verifier') ||
        (function () { try { return localStorage.getItem('vg_verifier_' + CLIENT_ID); } catch { return null; } })();

      if (expectedState && state !== expectedState) {
        showError('State mismatch detected — aborted for CSRF protection.');
        return;
      }
      if (!verifier) {
        showError('PKCE code_verifier missing in this browser session. Please click "Login with VanguardAuth" again from this page.');
        return;
      }

      try {
        const tokenRes = await fetch(AUTH_SERVER + '/api/v1/oauth/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            grant_type: 'authorization_code',
            code,
            client_id: CLIENT_ID,
            redirect_uri: REDIRECT_URI,
            code_verifier: verifier,
          }),
        });
        const tokens = await tokenRes.json();
        if (!tokenRes.ok) throw new Error(tokens.error || 'Token exchange failed');

        try {
          localStorage.removeItem('vg_verifier_' + CLIENT_ID);
          localStorage.removeItem('vg_state_' + CLIENT_ID);
        } catch {}
        sessionStorage.setItem('vg_refresh_token', tokens.refresh_token);
        window.history.replaceState({}, '', REDIRECT_URI);

        const userRes = await fetch(AUTH_SERVER + '/api/v1/oauth/userinfo', {
          headers: { Authorization: 'Bearer ' + tokens.access_token },
        });
        const userInfo = await userRes.json();
        const idClaims = decodeJwt(tokens.id_token);

        sessionStorage.setItem('vg_user_info', JSON.stringify(userInfo));
        sessionStorage.setItem('vg_id_claims', JSON.stringify(idClaims));
        renderLoggedIn(userInfo, idClaims);
      } catch (err) {
        const msg = err && err.message ? err.message : 'Authentication callback failed';
        if (msg === 'Failed to fetch') {
          showError('Failed to fetch from ' + AUTH_SERVER + '. Make sure AUTH_SERVER is your public Render URL (not a private ais-dev preview URL) and wait a few seconds if Render is waking up.');
        } else {
          showError(msg);
        }
      }
    })();
  </script>
</body>
</html>`;
}

export function buildProductStoreHtmlDemo(
  apiServerUrl: string,
  clientId: string,
  storeTitle = 'Product Showcase'
): string {
  const cleanServer = apiServerUrl.replace(/\/+$/, '');
  const safeStoreTitle = storeTitle.replace(/[<>&"']/g, '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeStoreTitle} — Powered by VanguardAuth Product API</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 0; }
    header { background: #ffffff; border-bottom: 1px solid #e2e8f0; position: sticky; top: 0; z-index: 20; }
    .nav-wrap { max-width: 1120px; margin: 0 auto; padding: 14px 20px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    .brand { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; }
    .nav-actions { display: flex; align-items: center; gap: 10px; }
    .user-chip { display: flex; align-items: center; gap: 10px; background: #f1f5f9; padding: 6px 12px 6px 6px; border-radius: 999px; font-size: 13px; }
    .user-chip img { width: 28px; height: 28px; border-radius: 50%; object-fit: cover; }
    .user-chip .initials { width: 28px; height: 28px; border-radius: 50%; background: #2563eb; color: #fff; font-weight: 700; font-size: 11px; display: flex; align-items: center; justify-content: center; }
    button { background: #2563eb; color: #fff; border: 0; padding: 9px 15px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; }
    button:hover { background: #1d4ed8; }
    button.ghost { background: #e2e8f0; color: #0f172a; }
    button.ghost:hover { background: #cbd5e1; }

    main { max-width: 1120px; margin: 0 auto; padding: 28px 20px 60px; }
    .toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 22px; }
    .toolbar input { padding: 9px 13px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; min-width: 240px; background: #fff; }
    .cats { display: flex; gap: 8px; flex-wrap: wrap; }
    .cats button { background: #fff; color: #475569; border: 1px solid #cbd5e1; padding: 7px 12px; font-weight: 500; }
    .cats button.active { background: #0f172a; color: #fff; border-color: #0f172a; }

    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 20px; }
    .pcard { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; cursor: pointer; transition: transform 0.15s ease, box-shadow 0.15s ease; display: flex; flex-direction: column; }
    .pcard:hover { transform: translateY(-2px); box-shadow: 0 10px 24px -12px rgba(15,23,42,0.18); }
    .pcard-img-wrap { aspect-ratio: 4 / 3; background: #f1f5f9; position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center; }
    .pcard-img-wrap img { width: 100%; height: 100%; object-fit: cover; }
    .pcard-body { padding: 16px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
    .pcard-meta { font-size: 12px; color: #64748b; display: flex; justify-content: space-between; gap: 8px; }
    .pcard-title { font-size: 16px; font-weight: 700; color: #0f172a; margin: 0; }
    .pcard-sub { font-size: 13px; color: #475569; margin: 0; line-height: 1.4; }
    .pcard-footer { margin-top: auto; padding-top: 10px; display: flex; align-items: center; justify-content: space-between; font-size: 14px; font-weight: 700; }
    .stock-in { font-size: 12px; font-weight: 600; color: #047857; }
    .stock-out { font-size: 12px; font-weight: 600; color: #b91c1c; }

    .empty, .err { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; text-align: center; color: #475569; font-size: 14px; }
    .err { background: #fef2f2; border-color: #fecaca; color: #991b1b; }

    /* Product Detail + Multi-Image Gallery Modal */
    .modal-bg { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.6); display: none; align-items: center; justify-content: center; padding: 20px; z-index: 50; }
    .modal-bg.open { display: flex; }
    .modal { background: #fff; border-radius: 16px; max-width: 920px; width: 100%; max-height: 90vh; overflow-y: auto; display: grid; grid-template-columns: 1.15fr 1fr; }
    @media (max-width: 760px) { .modal { grid-template-columns: 1fr; } }
    .gallery-col { padding: 20px; background: #f8fafc; border-right: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 12px; }
    .main-photo-box { aspect-ratio: 4 / 3; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; display: flex; align-items: center; justify-content: center; }
    .main-photo-box img { width: 100%; height: 100%; object-fit: contain; }
    .thumb-strip { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
    .thumb-btn { padding: 0; border: 2px solid transparent; border-radius: 8px; width: 64px; height: 64px; overflow: hidden; background: #fff; flex-shrink: 0; }
    .thumb-btn.active { border-color: #2563eb; }
    .thumb-btn img { width: 100%; height: 100%; object-fit: cover; }
    .caption-text { font-size: 12px; color: #64748b; }

    .detail-col { padding: 24px; display: flex; flex-direction: column; gap: 12px; }
    .detail-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .detail-price { font-size: 22px; font-weight: 800; color: #0f172a; }
    .detail-desc { font-size: 14px; color: #334155; line-height: 1.6; white-space: pre-wrap; }
    .specs-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 6px; }
    .specs-table td { padding: 7px 0; border-bottom: 1px solid #f1f5f9; }
    .specs-table td:first-child { color: #64748b; width: 42%; font-weight: 500; }
    .specs-table td:last-child { color: #0f172a; font-weight: 600; }
  </style>
</head>
<body>
  <header>
    <div class="nav-wrap">
      <div class="brand">${safeStoreTitle}</div>
      <div class="nav-actions">
        <div id="user-chip" class="user-chip" style="display:none;">
          <img id="hdr-avatar" alt="Avatar" referrerpolicy="no-referrer" style="display:none;" />
          <div id="hdr-initials" class="initials" style="display:none;"></div>
          <span id="hdr-name"></span>
        </div>
        <button id="auth-btn">Login</button>
        <button id="logout-btn" class="ghost" style="display:none;">Sign Out</button>
      </div>
    </div>
  </header>

  <main>
    <div class="toolbar">
      <div id="category-bar" class="cats"></div>
      <input id="search-input" type="search" placeholder="Search products, SKU, category..." />
    </div>
    <div id="error-box" class="err" style="display:none;"></div>
    <div id="product-grid" class="grid"></div>
    <div id="empty-box" class="empty" style="display:none;">No published products found for this application yet.</div>
  </main>

  <div id="modal-bg" class="modal-bg">
    <div class="modal" role="dialog" aria-modal="true">
      <div class="gallery-col">
        <div class="main-photo-box">
          <img id="m-main-img" alt="Product Photo" referrerpolicy="no-referrer" />
        </div>
        <div id="m-caption" class="caption-text"></div>
        <div id="m-thumbs" class="thumb-strip"></div>
      </div>
      <div class="detail-col">
        <div class="detail-top">
          <div>
            <div id="m-cat" style="font-size:12px;color:#64748b;"></div>
            <h2 id="m-title" style="margin:4px 0 0;font-size:20px;"></h2>
            <div id="m-sub" style="font-size:13px;color:#475569;margin-top:4px;"></div>
          </div>
          <button id="m-close" class="ghost" type="button">Close</button>
        </div>
        <div style="display:flex;align-items:center;gap:12px;">
          <div id="m-price" class="detail-price"></div>
          <span id="m-stock"></span>
        </div>
        <div id="m-sku" style="font-size:12px;font-family:ui-monospace,monospace;color:#64748b;"></div>
        <div id="m-desc" class="detail-desc"></div>
        <table id="m-specs" class="specs-table"></table>
      </div>
    </div>
  </div>

  <script>
    const API_SERVER = '${cleanServer}';
    const CLIENT_ID = '${clientId}';
    const REDIRECT_URI = window.location.origin + window.location.pathname;

    let allProducts = [];
    let selectedCategory = 'All';

    function isSafeHttpUrl(url) {
      try {
        const u = new URL(url);
        return u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        return false;
      }
    }

    function formatPrice(price, currency) {
      if (!price && price !== 0) return '';
      try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'INR' }).format(price);
      } catch {
        return (currency || 'INR') + ' ' + price;
      }
    }

    function renderUserHeader(userInfo) {
      const chip = document.getElementById('user-chip');
      const authBtn = document.getElementById('auth-btn');
      const logoutBtn = document.getElementById('logout-btn');
      const nameEl = document.getElementById('hdr-name');
      const imgEl = document.getElementById('hdr-avatar');
      const initEl = document.getElementById('hdr-initials');

      const displayName = userInfo.name || userInfo.email || 'Signed In';
      nameEl.textContent = displayName + (userInfo.email ? ' (' + userInfo.email + ')' : '');
      chip.style.display = 'flex';
      authBtn.style.display = 'none';
      logoutBtn.style.display = 'inline-block';

      if (userInfo.picture && isSafeHttpUrl(userInfo.picture)) {
        imgEl.src = userInfo.picture;
        imgEl.style.display = 'block';
        initEl.style.display = 'none';
        imgEl.onerror = function () {
          imgEl.style.display = 'none';
          initEl.textContent = displayName.slice(0, 2).toUpperCase();
          initEl.style.display = 'flex';
        };
      } else {
        imgEl.style.display = 'none';
        initEl.textContent = displayName.slice(0, 2).toUpperCase();
        initEl.style.display = 'flex';
      }
    }

    function openProductModal(product) {
      const bg = document.getElementById('modal-bg');
      const mainImg = document.getElementById('m-main-img');
      const captionEl = document.getElementById('m-caption');
      const thumbsEl = document.getElementById('m-thumbs');
      const specsEl = document.getElementById('m-specs');

      document.getElementById('m-cat').textContent = product.category || 'Product';
      document.getElementById('m-title').textContent = product.title || '';
      document.getElementById('m-sub').textContent = product.subtitle || '';
      document.getElementById('m-price').textContent = formatPrice(product.price, product.currency);
      const stockEl = document.getElementById('m-stock');
      stockEl.textContent = product.inStock ? 'In Stock' : 'Out of Stock';
      stockEl.className = product.inStock ? 'stock-in' : 'stock-out';
      document.getElementById('m-sku').textContent = product.sku ? 'SKU: ' + product.sku : '';
      document.getElementById('m-desc').textContent = product.description || '';

      thumbsEl.textContent = '';
      const validImages = (product.images || []).filter(function (img) {
        return img && isSafeHttpUrl(img.url);
      });

      function selectImage(idx) {
        const chosen = validImages[idx];
        if (!chosen) return;
        mainImg.src = chosen.url;
        mainImg.style.display = 'block';
        captionEl.textContent = chosen.caption || ('Image ' + (idx + 1) + ' of ' + validImages.length);
        Array.from(thumbsEl.children).forEach(function (btn, bIdx) {
          btn.className = bIdx === idx ? 'thumb-btn active' : 'thumb-btn';
        });
      }

      if (validImages.length > 0) {
        validImages.forEach(function (img, idx) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = idx === 0 ? 'thumb-btn active' : 'thumb-btn';
          const tImg = document.createElement('img');
          tImg.src = isSafeHttpUrl(img.thumbUrl) ? img.thumbUrl : img.url;
          tImg.alt = img.caption || ('Thumbnail ' + (idx + 1));
          tImg.referrerPolicy = 'no-referrer';
          btn.appendChild(tImg);
          btn.addEventListener('click', function () { selectImage(idx); });
          thumbsEl.appendChild(btn);
        });
        selectImage(0);
      } else {
        mainImg.style.display = 'none';
        captionEl.textContent = 'No images attached';
      }

      specsEl.textContent = '';
      (product.specs || []).forEach(function (spec) {
        const tr = document.createElement('tr');
        const td1 = document.createElement('td');
        td1.textContent = spec.label || '';
        const td2 = document.createElement('td');
        td2.textContent = spec.value || '';
        tr.appendChild(td1);
        tr.appendChild(td2);
        specsEl.appendChild(tr);
      });

      bg.classList.add('open');
    }

    document.getElementById('m-close').addEventListener('click', function () {
      document.getElementById('modal-bg').classList.remove('open');
    });
    document.getElementById('modal-bg').addEventListener('click', function (e) {
      if (e.target === this) this.classList.remove('open');
    });

    function renderProducts() {
      const grid = document.getElementById('product-grid');
      const empty = document.getElementById('empty-box');
      const q = (document.getElementById('search-input').value || '').trim().toLowerCase();

      const filtered = allProducts.filter(function (p) {
        const catOk = selectedCategory === 'All' || (p.category || 'General') === selectedCategory;
        const textOk = !q ||
          (p.title || '').toLowerCase().includes(q) ||
          (p.subtitle || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q);
        return catOk && textOk;
      });

      grid.textContent = '';
      if (filtered.length === 0) {
        empty.style.display = 'block';
        return;
      }
      empty.style.display = 'none';

      filtered.forEach(function (p) {
        const card = document.createElement('div');
        card.className = 'pcard';
        card.addEventListener('click', function () { openProductModal(p); });

        const imgWrap = document.createElement('div');
        imgWrap.className = 'pcard-img-wrap';
        const cover = (p.images || []).find(function (img) { return img && isSafeHttpUrl(img.url); });
        if (cover) {
          const img = document.createElement('img');
          img.src = cover.url;
          img.alt = p.title || 'Product';
          img.referrerPolicy = 'no-referrer';
          imgWrap.appendChild(img);
        } else {
          const noImg = document.createElement('span');
          noImg.style.fontSize = '12px';
          noImg.style.color = '#64748b';
          noImg.textContent = 'No Image';
          imgWrap.appendChild(noImg);
        }

        const body = document.createElement('div');
        body.className = 'pcard-body';

        const meta = document.createElement('div');
        meta.className = 'pcard-meta';
        const catSpan = document.createElement('span');
        catSpan.textContent = p.category || 'General';
        const countSpan = document.createElement('span');
        const imgCount = Array.isArray(p.images) ? p.images.length : 0;
        countSpan.textContent = imgCount + (imgCount === 1 ? ' photo' : ' photos');
        meta.appendChild(catSpan);
        meta.appendChild(countSpan);

        const title = document.createElement('h3');
        title.className = 'pcard-title';
        title.textContent = p.title || '';

        const sub = document.createElement('p');
        sub.className = 'pcard-sub';
        sub.textContent = p.subtitle || (p.description || '').slice(0, 90);

        const footer = document.createElement('div');
        footer.className = 'pcard-footer';
        const priceEl = document.createElement('span');
        priceEl.textContent = formatPrice(p.price, p.currency);
        const stockEl = document.createElement('span');
        stockEl.className = p.inStock ? 'stock-in' : 'stock-out';
        stockEl.textContent = p.inStock ? 'In Stock' : 'Out of Stock';
        footer.appendChild(priceEl);
        footer.appendChild(stockEl);

        body.appendChild(meta);
        body.appendChild(title);
        body.appendChild(sub);
        body.appendChild(footer);
        card.appendChild(imgWrap);
        card.appendChild(body);
        grid.appendChild(card);
      });
    }

    function renderCategories() {
      const bar = document.getElementById('category-bar');
      bar.textContent = '';
      const cats = ['All'];
      allProducts.forEach(function (p) {
        const c = p.category || 'General';
        if (cats.indexOf(c) === -1) cats.push(c);
      });
      cats.forEach(function (cat) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = cat;
        btn.className = cat === selectedCategory ? 'active' : '';
        btn.addEventListener('click', function () {
          selectedCategory = cat;
          renderCategories();
          renderProducts();
        });
        bar.appendChild(btn);
      });
    }

    document.getElementById('search-input').addEventListener('input', renderProducts);

    async function loadProducts() {
      try {
        const res = await fetch(API_SERVER + '/api/v1/public/products?clientId=' + encodeURIComponent(CLIENT_ID));
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load products');
        allProducts = data.products || [];
        renderCategories();
        renderProducts();
      } catch (err) {
        const box = document.getElementById('error-box');
        box.style.display = 'block';
        box.textContent = err && err.message ? err.message : 'Unable to fetch products from API server.';
      }
    }

    // Optional VanguardAuth PKCE Sign-In
    function base64Url(bytes) {
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
    }
    function randomString(len) {
      const arr = new Uint8Array(len);
      crypto.getRandomValues(arr);
      return base64Url(arr);
    }
    async function sha256Challenge(verifier) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      return base64Url(new Uint8Array(hash));
    }

    document.getElementById('auth-btn').addEventListener('click', async function () {
      const verifier = randomString(32);
      const challenge = await sha256Challenge(verifier);
      const state = randomString(16);
      const nonce = randomString(16);
      try {
        localStorage.setItem('vg_verifier_' + CLIENT_ID, verifier);
        localStorage.setItem('vg_state_' + CLIENT_ID, state);
      } catch {}
      sessionStorage.setItem('vg_verifier', verifier);
      sessionStorage.setItem('vg_state', state);

      const url = new URL(API_SERVER + '/oauth/authorize');
      url.searchParams.set('client_id', CLIENT_ID);
      url.searchParams.set('redirect_uri', REDIRECT_URI);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('scope', 'openid profile email');
      url.searchParams.set('state', state);
      url.searchParams.set('nonce', nonce);
      url.searchParams.set('code_challenge', challenge);
      url.searchParams.set('code_challenge_method', 'S256');
      window.location.assign(url.toString());
    });

    document.getElementById('logout-btn').addEventListener('click', function () {
      sessionStorage.clear();
      window.location.replace(REDIRECT_URI);
    });

    (async function init() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const state = params.get('state');
      if (code) {
        const expectedState = sessionStorage.getItem('vg_state') || localStorage.getItem('vg_state_' + CLIENT_ID);
        const verifier = sessionStorage.getItem('vg_verifier') || localStorage.getItem('vg_verifier_' + CLIENT_ID);
        if (verifier && (!expectedState || state === expectedState)) {
          try {
            const tokenRes = await fetch(API_SERVER + '/api/v1/oauth/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                grant_type: 'authorization_code',
                code: code,
                client_id: CLIENT_ID,
                redirect_uri: REDIRECT_URI,
                code_verifier: verifier,
              }),
            });
            const tokens = await tokenRes.json();
            if (tokenRes.ok && tokens.access_token) {
              window.history.replaceState({}, '', REDIRECT_URI);
              const uRes = await fetch(API_SERVER + '/api/v1/oauth/userinfo', {
                headers: { Authorization: 'Bearer ' + tokens.access_token },
              });
              const userInfo = await uRes.json();
              sessionStorage.setItem('vg_user_info', JSON.stringify(userInfo));
              renderUserHeader(userInfo);
            }
          } catch {}
        }
      } else {
        const saved = sessionStorage.getItem('vg_user_info');
        if (saved) renderUserHeader(JSON.parse(saved));
      }
      await loadProducts();
    })();
  </script>
</body>
</html>`;
}
