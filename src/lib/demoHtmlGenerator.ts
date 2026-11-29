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
    .meta { font-size: 12px; font-family: ui-monospace, monospace; background: #f1f5f9; padding: 10px 12px; border-radius: 8px; margin: 16px 0; word-break: break-all; }
    button { background: #2563eb; color: #fff; border: 0; padding: 10px 16px; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; }
    button.secondary { background: #0f172a; margin-left: 8px; }
    pre { background: #0f172a; color: #e2e8f0; padding: 14px; border-radius: 8px; font-size: 12px; overflow-x: auto; }
    .err { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 12px; border-radius: 8px; font-size: 13px; margin-top: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>My External Website — Connected to VanguardAuth</h1>
    <p>This standalone HTML file integrates your centralized authentication server using OAuth 2.0 Authorization Code + PKCE (S256).</p>
    <div class="meta">
      Auth Server: <strong>${cleanServer}</strong><br />
      Client ID: <strong>${clientId}</strong><br />
      Redirect URI (add this exact URL in Developer Console): <strong id="current-uri"></strong>
    </div>

    <div id="actions">
      <button id="login-btn">Login with VanguardAuth</button>
      <button id="logout-btn" class="secondary" style="display:none;">Sign Out</button>
    </div>

    <div id="error-box" class="err" style="display:none;"></div>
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
    document.getElementById('current-uri').textContent = REDIRECT_URI;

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

    document.getElementById('login-btn').addEventListener('click', async () => {
      const verifier = randomString(32);
      const challenge = await sha256Challenge(verifier);
      const state = randomString(16);
      const nonce = randomString(16);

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
      window.location.replace(REDIRECT_URI);
    });

    (async function handleCallback() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const state = params.get('state');
      if (!code) return;

      const expectedState = sessionStorage.getItem('vg_state');
      const verifier = sessionStorage.getItem('vg_verifier');
      if (expectedState && state !== expectedState) {
        showError('State mismatch detected — aborted for CSRF protection.');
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

        sessionStorage.setItem('vg_refresh_token', tokens.refresh_token);
        window.history.replaceState({}, '', REDIRECT_URI);

        const userRes = await fetch(AUTH_SERVER + '/api/v1/oauth/userinfo', {
          headers: { Authorization: 'Bearer ' + tokens.access_token },
        });
        const userInfo = await userRes.json();

        document.getElementById('profile-box').style.display = 'block';
        document.getElementById('logout-btn').style.display = 'inline-block';
        document.getElementById('userinfo-json').textContent = JSON.stringify(userInfo, null, 2);
        document.getElementById('idtoken-json').textContent = JSON.stringify(decodeJwt(tokens.id_token), null, 2);
      } catch (err) {
        showError(err.message || 'Authentication callback failed');
      }
    })();
  </script>
</body>
</html>`;
}
