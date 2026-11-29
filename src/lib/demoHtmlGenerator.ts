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
