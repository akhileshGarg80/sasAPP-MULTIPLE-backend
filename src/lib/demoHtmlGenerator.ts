export function buildStandaloneHtmlDemo(authServerUrl: string, clientId: string): string {
  const cleanServer = authServerUrl.replace(/\/+$/, '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>External Site Demo — VanguardAuth OAuth 2.0 + PKCE</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 40px 20px; }
    .card { max-width: 680px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; color: #475569; line-height: 1.5; }
    .meta { font-size: 12px; font-family: ui-monospace, monospace; background: #f1f5f9; padding: 10px 12px; border-radius: 8px; margin: 16px 0; word-break: break-all; line-height: 1.6; }
    button { background: #2563eb; color: #fff; border: 0; padding: 10px 16px; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; }
    button.secondary { background: #0f172a; margin-left: 8px; }
    pre { background: #0f172a; color: #e2e8f0; padding: 14px; border-radius: 8px; font-size: 12px; overflow-x: auto; }
    .err { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 12px; border-radius: 8px; font-size: 13px; margin-top: 12px; }
    .ok { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 12px; border-radius: 8px; font-size: 13px; margin-top: 16px; font-weight: 500; }
  </style>
</head>
<body>
  <div class="card">
    <h1>My External Website — Connected to VanguardAuth</h1>
    <p>Deploy this single HTML file anywhere (Vercel, Netlify, GitHub Pages, or localhost) without editing the code. It automatically uses the current page URL as its OAuth 2.0 callback.</p>
    <div class="meta">
      Auth Server: <strong>${cleanServer}</strong><br />
      Client ID: <strong>${clientId}</strong><br />
      Current Page URL (paste this in Dashboard): <strong id="current-uri"></strong>
    </div>

    <div id="actions">
      <button id="login-btn">Login with VanguardAuth</button>
      <button id="logout-btn" class="secondary" style="display:none;">Sign Out</button>
    </div>

    <div id="error-box" class="err" style="display:none;"></div>
    <div id="status-box" class="ok" style="display:none;"></div>

    <div id="profile-box" style="display:none; margin-top: 20px;">
      <p><strong>Authenticated User Info (from /api/v1/oauth/userinfo):</strong></p>
      <pre id="userinfo-json"></pre>
      <p><strong>Decoded RS256 ID Token Claims:</strong></p>
      <pre id="idtoken-json"></pre>
    </div>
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

    function renderLoggedIn(userInfo, idClaims) {
      const statusBox = document.getElementById('status-box');
      statusBox.style.display = 'block';
      statusBox.textContent = 'Login Successful! Signed in as ' + (userInfo.name || 'User') + ' (' + (userInfo.email || '') + ') on ' + REDIRECT_URI;
      document.getElementById('login-btn').style.display = 'none';
      document.getElementById('logout-btn').style.display = 'inline-block';
      document.getElementById('profile-box').style.display = 'block';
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
