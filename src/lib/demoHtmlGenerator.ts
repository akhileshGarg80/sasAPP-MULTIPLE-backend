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

export function buildPublicCatalogHtmlDemo(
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
  <title>${safeStoreTitle} — Public Product Catalog</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 0; }
    header { background: #ffffff; border-bottom: 1px solid #e2e8f0; position: sticky; top: 0; z-index: 20; }
    .nav-wrap { max-width: 1120px; margin: 0 auto; padding: 15px 20px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    .brand { font-size: 19px; font-weight: 700; letter-spacing: -0.02em; }
    .subtitle { font-size: 12px; color: #64748b; }

    main { max-width: 1120px; margin: 0 auto; padding: 26px 20px 60px; }
    .toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 22px; }
    .toolbar input { padding: 9px 13px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; min-width: 240px; background: #fff; }
    .cats { display: flex; gap: 8px; flex-wrap: wrap; }
    .cats button { background: #fff; color: #475569; border: 1px solid #cbd5e1; padding: 7px 12px; border-radius: 8px; font-size: 13px; font-weight: 500; cursor: pointer; }
    .cats button.active { background: #0f172a; color: #fff; border-color: #0f172a; }

    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 20px; }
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

    .modal-bg { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.62); display: none; align-items: center; justify-content: center; padding: 20px; z-index: 50; }
    .modal-bg.open { display: flex; }
    .modal { background: #fff; border-radius: 16px; max-width: 920px; width: 100%; max-height: 90vh; overflow-y: auto; display: grid; grid-template-columns: 1.15fr 1fr; }
    @media (max-width: 760px) { .modal { grid-template-columns: 1fr; } }
    .gallery-col { padding: 20px; background: #f8fafc; border-right: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 12px; }
    .main-photo-box { aspect-ratio: 4 / 3; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; display: flex; align-items: center; justify-content: center; }
    .main-photo-box img { width: 100%; height: 100%; object-fit: contain; }
    .thumb-strip { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
    .thumb-btn { padding: 0; border: 2px solid transparent; border-radius: 8px; width: 64px; height: 64px; overflow: hidden; background: #fff; flex-shrink: 0; cursor: pointer; }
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
    button.ghost { background: #e2e8f0; color: #0f172a; border: 0; padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <header>
    <div class="nav-wrap">
      <div>
        <div class="brand">${safeStoreTitle}</div>
        <div class="subtitle">Public Product Showcase (View-Only Storefront)</div>
      </div>
      <div id="catalog-count" class="subtitle"></div>
    </div>
  </header>

  <main>
    <div class="toolbar">
      <div id="category-bar" class="cats"></div>
      <input id="search-input" type="search" placeholder="Search products, SKU, category..." />
    </div>
    <div id="error-box" class="err" style="display:none;"></div>
    <div id="product-grid" class="grid"></div>
    <div id="empty-box" class="empty" style="display:none;">No published products found for this storefront yet.</div>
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

      document.getElementById('catalog-count').textContent = filtered.length + ' products';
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

    (async function loadCatalog() {
      const errBox = document.getElementById('error-box');
      try {
        const res = await fetch(API_SERVER + '/api/v1/public/products?clientId=' + encodeURIComponent(CLIENT_ID));
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load catalog');
        allProducts = data.products || [];
        renderCategories();
        renderProducts();
      } catch (err) {
        errBox.style.display = 'block';
        errBox.textContent = err && err.message === 'Failed to fetch'
          ? 'Unable to connect to ' + API_SERVER + '. Verify API_SERVER URL or wait while server wakes up.'
          : (err && err.message ? err.message : 'Unable to fetch products.');
      }
    })();
  </script>
</body>
</html>`;
}

export function buildProductManagerHtmlDemo(
  apiServerUrl: string,
  clientId: string,
  storeTitle = 'Seller Admin Portal',
  publicStoreUrl = ''
): string {
  const cleanServer = apiServerUrl.replace(/\/+$/, '');
  const safeStoreTitle = storeTitle.replace(/[<>&"']/g, '');
  const cleanPublicUrl = publicStoreUrl.trim().replace(/[<>"']/g, '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeStoreTitle} — Authorized Product Manager</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 0; }
    header { background: #ffffff; border-bottom: 1px solid #e2e8f0; position: sticky; top: 0; z-index: 20; }
    .nav-wrap { max-width: 1120px; margin: 0 auto; padding: 14px 20px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    .brand { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; }
    .brand-sub { font-size: 12px; color: #64748b; }
    .nav-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .user-chip { display: flex; align-items: center; gap: 10px; background: #f1f5f9; padding: 5px 12px 5px 5px; border-radius: 999px; font-size: 13px; }
    .user-chip img { width: 28px; height: 28px; border-radius: 50%; object-fit: cover; }
    .user-chip .initials { width: 28px; height: 28px; border-radius: 50%; background: #2563eb; color: #fff; font-weight: 700; font-size: 11px; display: flex; align-items: center; justify-content: center; }

    button, a.btn-link { background: #2563eb; color: #fff; border: 0; padding: 9px 15px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
    button:hover, a.btn-link:hover { background: #1d4ed8; }
    button:disabled { opacity: 0.55; cursor: not-allowed; }
    button.ghost, a.btn-link.ghost { background: #e2e8f0; color: #0f172a; }
    button.ghost:hover, a.btn-link.ghost:hover { background: #cbd5e1; }
    button.danger { background: #fee2e2; color: #991b1b; }
    button.danger:hover { background: #fecaca; }

    main { max-width: 1120px; margin: 0 auto; padding: 28px 20px 60px; }
    .gate-card { max-width: 560px; margin: 40px auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px; box-shadow: 0 4px 24px -8px rgba(15,23,42,0.08); }
    .gate-card h1 { font-size: 21px; margin: 0 0 8px; }
    .gate-card p { font-size: 14px; color: #475569; line-height: 1.55; margin: 0 0 18px; }
    .denied-box { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; border-radius: 12px; padding: 20px; max-width: 620px; margin: 30px auto; }
    .denied-box h2 { margin: 0 0 8px; font-size: 18px; }

    .ok { background: #ecfdf5; border: 1px solid #a7f3d0; color: #065f46; padding: 12px 15px; border-radius: 10px; font-size: 13px; margin-bottom: 16px; }
    .err { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 12px 15px; border-radius: 10px; font-size: 13px; margin-bottom: 16px; }

    .workspace-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 20px; }
    .workspace-top input { padding: 9px 13px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; min-width: 240px; background: #fff; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 20px; }
    .pcard { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; }
    .pcard-img-wrap { aspect-ratio: 4 / 3; background: #f1f5f9; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .pcard-img-wrap img { width: 100%; height: 100%; object-fit: cover; }
    .status-tag { position: absolute; top: 10px; left: 10px; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 6px; }
    .tag-pub { background: #d1fae5; color: #065f46; }
    .tag-draft { background: #fef3c7; color: #92400e; }
    .pcard-body { padding: 16px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
    .pcard-meta { font-size: 12px; color: #64748b; display: flex; justify-content: space-between; }
    .pcard-title { font-size: 16px; font-weight: 700; margin: 0; }
    .pcard-sub { font-size: 13px; color: #475569; margin: 0; line-height: 1.4; }
    .pcard-footer { margin-top: auto; padding-top: 10px; display: flex; align-items: center; justify-content: space-between; font-size: 14px; font-weight: 700; }
    .pcard-actions { margin-top: 10px; padding-top: 10px; border-top: 1px solid #f1f5f9; display: flex; gap: 8px; }
    .pcard-actions button { flex: 1; padding: 7px 10px; font-size: 12px; }

    .modal-bg { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.62); display: none; align-items: center; justify-content: center; padding: 20px; z-index: 50; }
    .modal-bg.open { display: flex; }
    .editor-modal { background: #fff; border-radius: 16px; max-width: 780px; width: 100%; max-height: 92vh; overflow-y: auto; padding: 24px; }
    .editor-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid #e2e8f0; margin-bottom: 18px; }
    .editor-head h2 { margin: 0; font-size: 19px; }
    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    @media (max-width: 640px) { .form-grid { grid-template-columns: 1fr; } }
    .full { grid-column: 1 / -1; }
    .f-label { display: block; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 5px; }
    .f-input, .f-select, .f-textarea { width: 100%; padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; font-family: inherit; background: #fff; color: #0f172a; }
    .f-textarea { resize: vertical; min-height: 82px; }
    .price-row { display: flex; gap: 8px; }
    .price-row select { width: 92px; flex-shrink: 0; }

    .section-box { margin-top: 18px; padding-top: 16px; border-top: 1px solid #e2e8f0; }
    .section-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
    .upload-label { display: inline-flex; align-items: center; gap: 6px; background: #0f172a; color: #fff; padding: 8px 13px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .img-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; margin-top: 12px; }
    .img-item { border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 10px; padding: 10px; display: flex; gap: 10px; align-items: flex-start; }
    .img-item img { width: 56px; height: 56px; object-fit: cover; border-radius: 6px; border: 1px solid #cbd5e1; background: #fff; flex-shrink: 0; }
    .img-item-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
    .img-item-top { display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: #64748b; }
    .img-mini-btns { display: flex; gap: 6px; }
    .img-mini-btns button { padding: 3px 7px; font-size: 11px; }
    .spec-row { display: grid; grid-template-columns: 1fr 1.2fr auto; gap: 8px; margin-bottom: 8px; align-items: center; }
    @media (max-width: 540px) { .spec-row { grid-template-columns: 1fr; } }
    .editor-actions { margin-top: 20px; display: flex; gap: 10px; justify-content: flex-end; border-top: 1px solid #e2e8f0; padding-top: 16px; }
  </style>
</head>
<body>
  <header>
    <div class="nav-wrap">
      <div>
        <div class="brand">${safeStoreTitle}</div>
        <div class="brand-sub">Seller / Admin Portal (Gmail-Restricted Product Management)</div>
      </div>
      <div class="nav-actions">
        <a id="public-store-link" class="btn-link ghost" target="_blank" rel="noopener noreferrer" style="display:none;">View Public Storefront</a>
        <div id="user-chip" class="user-chip" style="display:none;">
          <img id="hdr-avatar" alt="Avatar" referrerpolicy="no-referrer" style="display:none;" />
          <div id="hdr-initials" class="initials" style="display:none;"></div>
          <span id="hdr-name"></span>
        </div>
        <button id="add-product-btn" type="button" style="display:none;">+ Add Product</button>
        <button id="auth-btn" type="button">Sign In with Authorized Gmail</button>
        <button id="logout-btn" class="ghost" type="button" style="display:none;">Sign Out</button>
      </div>
    </div>
  </header>

  <main>
    <div id="gate-card" class="gate-card">
      <h1>Authorized Product Manager</h1>
      <p>Sign in with your Gmail / VanguardAuth account to add, edit, or delete products and upload multi-image galleries to ImgBB. Only Gmail accounts added by the site owner can manage products here.</p>
      <button id="gate-login-btn" type="button">Sign In to Manage Products</button>
    </div>

    <div id="denied-box" class="denied-box" style="display:none;">
      <h2>Access Denied — Gmail Not Authorized</h2>
      <p id="denied-msg" style="font-size:14px;line-height:1.5;margin:0 0 14px;"></p>
      <button id="switch-account-btn" class="ghost" type="button">Sign Out &amp; Use Another Gmail</button>
    </div>

    <div id="workspace" style="display:none;">
      <div id="status-box" class="ok" style="display:none;"></div>
      <div id="error-box" class="err" style="display:none;"></div>

      <div class="workspace-top">
        <input id="search-input" type="search" placeholder="Search your products by title, SKU, category..." />
        <button id="top-add-btn" type="button">+ Add New Product</button>
      </div>

      <div id="product-grid" class="grid"></div>
      <div id="empty-box" style="display:none;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;text-align:center;color:#475569;font-size:14px;">
        No products added yet. Click <strong>+ Add New Product</strong> to upload ImgBB images and publish your first product.
      </div>
    </div>
  </main>

  <!-- Add / Edit Product + ImgBB Upload Modal -->
  <div id="editor-modal-bg" class="modal-bg">
    <div class="editor-modal" role="dialog" aria-modal="true">
      <div class="editor-head">
        <h2 id="editor-title">Add New Product</h2>
        <button id="editor-close" class="ghost" type="button">Close</button>
      </div>

      <div id="editor-err" class="err" style="display:none;"></div>

      <form id="product-form">
        <div class="form-grid">
          <div class="full">
            <label class="f-label" for="ed-title">Product Title *</label>
            <input id="ed-title" class="f-input" type="text" required placeholder="e.g. Wireless ANC Headphones" />
          </div>
          <div>
            <label class="f-label" for="ed-subtitle">Short Subtitle</label>
            <input id="ed-subtitle" class="f-input" type="text" placeholder="e.g. 40h battery · Bluetooth 5.3" />
          </div>
          <div>
            <label class="f-label" for="ed-category">Category</label>
            <input id="ed-category" class="f-input" type="text" value="General" placeholder="e.g. Electronics" />
          </div>
          <div>
            <label class="f-label" for="ed-price">Price *</label>
            <div class="price-row">
              <select id="ed-currency" class="f-select">
                <option value="INR">INR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
              <input id="ed-price" class="f-input" type="number" min="0" step="0.01" value="0" required />
            </div>
          </div>
          <div>
            <label class="f-label" for="ed-sku">SKU (Optional)</label>
            <input id="ed-sku" class="f-input" type="text" placeholder="SKU-001" />
          </div>
          <div>
            <label class="f-label" for="ed-status">Visibility</label>
            <select id="ed-status" class="f-select">
              <option value="published">Published (Live on Public Storefront)</option>
              <option value="draft">Draft (Hidden from Public)</option>
            </select>
          </div>
          <div style="display:flex;align-items:flex-end;padding-bottom:8px;">
            <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:600;cursor:pointer;">
              <input id="ed-instock" type="checkbox" checked />
              <span>In Stock</span>
            </label>
          </div>
          <div class="full">
            <label class="f-label" for="ed-desc">Full Description &amp; Details</label>
            <textarea id="ed-desc" class="f-textarea" placeholder="Write complete product details, features, warranty, and box contents..."></textarea>
          </div>
        </div>

        <div class="section-box">
          <div class="section-head">
            <div>
              <div class="f-label" style="margin-bottom:2px;">Product Images (Uploaded to ImgBB)</div>
              <div style="font-size:12px;color:#64748b;">Select multiple photos; the first photo is the cover photo.</div>
            </div>
            <label class="upload-label">
              <span>+ Upload Photos to ImgBB</span>
              <input id="ed-files" type="file" accept="image/*" multiple style="display:none;" />
            </label>
          </div>
          <div id="ed-upload-status" style="font-size:12px;color:#1d4ed8;font-weight:600;margin-bottom:8px;display:none;"></div>
          <div style="display:flex;gap:8px;">
            <input id="ed-manual-url" class="f-input" type="url" placeholder="Or paste an image URL (https://...)" />
            <button id="ed-add-url-btn" class="ghost" type="button" style="white-space:nowrap;">Add URL</button>
          </div>
          <div id="ed-img-list" class="img-list"></div>
        </div>

        <div class="section-box">
          <div class="section-head">
            <div class="f-label" style="margin:0;">Specifications &amp; Extra Details (Optional)</div>
            <button id="ed-add-spec-btn" class="ghost" type="button" style="padding:5px 10px;font-size:12px;">+ Add Detail Row</button>
          </div>
          <div id="ed-spec-list"></div>
        </div>

        <div class="editor-actions">
          <button id="ed-cancel-btn" class="ghost" type="button">Cancel</button>
          <button id="ed-submit-btn" type="submit">Save Product</button>
        </div>
      </form>
    </div>
  </div>

  <script>
    const API_SERVER = '${cleanServer}';
    const CLIENT_ID = '${clientId}';
    const PUBLIC_STORE_URL = '${cleanPublicUrl}';
    const REDIRECT_URI = window.location.origin + window.location.pathname;

    // Bearer access token held strictly in JS memory (never localStorage/sessionStorage)
    let currentAccessToken = null;
    let managedProducts = [];
    let editingProductId = null;
    let editorImages = [];
    let editorSpecs = [{ label: '', value: '' }];
    let isUploadingImages = false;

    function isSafeHttpUrl(url) {
      try {
        const u = new URL(url);
        return u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        return false;
      }
    }

    if (PUBLIC_STORE_URL && isSafeHttpUrl(PUBLIC_STORE_URL)) {
      const link = document.getElementById('public-store-link');
      link.href = PUBLIC_STORE_URL;
      link.style.display = 'inline-flex';
    }

    function formatPrice(price, currency) {
      if (!price && price !== 0) return '';
      try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'INR' }).format(price);
      } catch {
        return (currency || 'INR') + ' ' + price;
      }
    }

    function showStatus(msg) {
      const box = document.getElementById('status-box');
      if (!msg) { box.style.display = 'none'; return; }
      box.textContent = msg;
      box.style.display = 'block';
    }

    function showError(msg) {
      const box = document.getElementById('error-box');
      if (!msg) { box.style.display = 'none'; return; }
      box.textContent = msg;
      box.style.display = 'block';
    }

    function showEditorError(msg) {
      const box = document.getElementById('editor-err');
      if (!msg) { box.style.display = 'none'; return; }
      box.textContent = msg;
      box.style.display = 'block';
    }

    function renderUserHeader(userInfo, authorized) {
      const chip = document.getElementById('user-chip');
      const authBtn = document.getElementById('auth-btn');
      const logoutBtn = document.getElementById('logout-btn');
      const addBtn = document.getElementById('add-product-btn');
      const nameEl = document.getElementById('hdr-name');
      const imgEl = document.getElementById('hdr-avatar');
      const initEl = document.getElementById('hdr-initials');

      const displayName = userInfo.name || userInfo.email || 'Signed In';
      nameEl.textContent = userInfo.email ? displayName + ' (' + userInfo.email + ')' : displayName;
      chip.style.display = 'flex';
      authBtn.style.display = 'none';
      logoutBtn.style.display = 'inline-block';
      addBtn.style.display = authorized ? 'inline-block' : 'none';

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

    function renderManagedProducts() {
      const grid = document.getElementById('product-grid');
      const empty = document.getElementById('empty-box');
      const q = (document.getElementById('search-input').value || '').trim().toLowerCase();

      const filtered = managedProducts.filter(function (p) {
        return !q ||
          (p.title || '').toLowerCase().includes(q) ||
          (p.subtitle || '').toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q);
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

        const badge = document.createElement('span');
        badge.className = 'status-tag ' + (p.status === 'published' ? 'tag-pub' : 'tag-draft');
        badge.textContent = p.status === 'published' ? 'PUBLISHED' : 'DRAFT';
        imgWrap.appendChild(badge);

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
        stockEl.style.fontSize = '12px';
        stockEl.style.color = p.inStock ? '#047857' : '#b91c1c';
        stockEl.textContent = p.inStock ? 'In Stock' : 'Out of Stock';
        footer.appendChild(priceEl);
        footer.appendChild(stockEl);

        const actRow = document.createElement('div');
        actRow.className = 'pcard-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'ghost';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', function () { openEditorModal(p); });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'danger';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', function () { deleteProduct(p.productId); });

        actRow.appendChild(editBtn);
        actRow.appendChild(delBtn);

        body.appendChild(meta);
        body.appendChild(title);
        body.appendChild(sub);
        body.appendChild(footer);
        body.appendChild(actRow);
        card.appendChild(imgWrap);
        card.appendChild(body);
        grid.appendChild(card);
      });
    }

    document.getElementById('search-input').addEventListener('input', renderManagedProducts);

    async function loadAuthorizedProducts(userInfo) {
      showError('');
      try {
        const res = await fetch(API_SERVER + '/api/v1/products?clientId=' + encodeURIComponent(CLIENT_ID), {
          headers: { Authorization: 'Bearer ' + currentAccessToken },
        });
        const data = await res.json();

        if (res.status === 403 || !res.ok) {
          renderUserHeader(userInfo, false);
          document.getElementById('gate-card').style.display = 'none';
          document.getElementById('workspace').style.display = 'none';
          document.getElementById('denied-box').style.display = 'block';
          document.getElementById('denied-msg').textContent =
            data.error || ('Your Gmail (' + (userInfo.email || 'unknown') + ') is not authorized to add or edit products here.');
          return;
        }

        renderUserHeader(userInfo, true);
        document.getElementById('gate-card').style.display = 'none';
        document.getElementById('denied-box').style.display = 'none';
        document.getElementById('workspace').style.display = 'block';

        if (!PUBLIC_STORE_URL && data.websiteUrl && isSafeHttpUrl(data.websiteUrl)) {
          const link = document.getElementById('public-store-link');
          link.href = data.websiteUrl;
          link.style.display = 'inline-flex';
        }

        managedProducts = data.products || [];
        renderManagedProducts();
      } catch (err) {
        document.getElementById('gate-card').style.display = 'none';
        document.getElementById('workspace').style.display = 'block';
        showError(err && err.message ? err.message : 'Unable to verify seller permission.');
      }
    }

    function renderEditorImages() {
      const container = document.getElementById('ed-img-list');
      container.textContent = '';

      editorImages.forEach(function (img, idx) {
        const card = document.createElement('div');
        card.className = 'img-item';

        const thumb = document.createElement('img');
        thumb.src = isSafeHttpUrl(img.thumbUrl) ? img.thumbUrl : img.url;
        thumb.alt = img.caption || ('Image ' + (idx + 1));
        thumb.referrerPolicy = 'no-referrer';

        const meta = document.createElement('div');
        meta.className = 'img-item-meta';

        const top = document.createElement('div');
        top.className = 'img-item-top';
        const label = document.createElement('span');
        label.textContent = (idx === 0 ? 'Cover' : '#' + (idx + 1)) + ' · ' + (img.provider || 'imgbb');
        top.appendChild(label);

        const btns = document.createElement('div');
        btns.className = 'img-mini-btns';
        if (idx > 0) {
          const coverBtn = document.createElement('button');
          coverBtn.type = 'button';
          coverBtn.className = 'ghost';
          coverBtn.textContent = 'Cover';
          coverBtn.addEventListener('click', function () {
            const picked = editorImages.splice(idx, 1)[0];
            editorImages.unshift(picked);
            renderEditorImages();
          });
          btns.appendChild(coverBtn);
        }
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'danger';
        rmBtn.textContent = 'X';
        rmBtn.addEventListener('click', function () {
          editorImages.splice(idx, 1);
          renderEditorImages();
        });
        btns.appendChild(rmBtn);
        top.appendChild(btns);

        const capInput = document.createElement('input');
        capInput.type = 'text';
        capInput.className = 'f-input';
        capInput.style.padding = '5px 8px';
        capInput.style.fontSize = '12px';
        capInput.placeholder = 'Caption (optional)';
        capInput.value = img.caption || '';
        capInput.addEventListener('input', function (e) {
          editorImages[idx].caption = e.target.value;
        });

        meta.appendChild(top);
        meta.appendChild(capInput);
        card.appendChild(thumb);
        card.appendChild(meta);
        container.appendChild(card);
      });
    }

    function renderEditorSpecs() {
      const container = document.getElementById('ed-spec-list');
      container.textContent = '';

      editorSpecs.forEach(function (spec, idx) {
        const row = document.createElement('div');
        row.className = 'spec-row';

        const kInput = document.createElement('input');
        kInput.type = 'text';
        kInput.className = 'f-input';
        kInput.placeholder = 'Detail name (e.g. Color, Size)';
        kInput.value = spec.label || '';
        kInput.addEventListener('input', function (e) {
          editorSpecs[idx].label = e.target.value;
        });

        const vInput = document.createElement('input');
        vInput.type = 'text';
        vInput.className = 'f-input';
        vInput.placeholder = 'Value (e.g. Black, 2 Years)';
        vInput.value = spec.value || '';
        vInput.addEventListener('input', function (e) {
          editorSpecs[idx].value = e.target.value;
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'danger';
        delBtn.textContent = 'Remove';
        delBtn.addEventListener('click', function () {
          if (editorSpecs.length > 1) {
            editorSpecs.splice(idx, 1);
          } else {
            editorSpecs = [{ label: '', value: '' }];
          }
          renderEditorSpecs();
        });

        row.appendChild(kInput);
        row.appendChild(vInput);
        row.appendChild(delBtn);
        container.appendChild(row);
      });
    }

    function openEditorModal(product) {
      showEditorError('');
      editingProductId = product ? product.productId : null;
      document.getElementById('editor-title').textContent = product ? 'Edit Product' : 'Add New Product';
      document.getElementById('ed-submit-btn').textContent = product ? 'Update Product' : 'Save Product';

      document.getElementById('ed-title').value = product ? (product.title || '') : '';
      document.getElementById('ed-subtitle').value = product ? (product.subtitle || '') : '';
      document.getElementById('ed-category').value = product ? (product.category || 'General') : 'General';
      document.getElementById('ed-price').value = product ? String(product.price ?? 0) : '0';
      document.getElementById('ed-currency').value = product ? (product.currency || 'INR') : 'INR';
      document.getElementById('ed-sku').value = product ? (product.sku || '') : '';
      document.getElementById('ed-status').value = product ? (product.status || 'published') : 'published';
      document.getElementById('ed-instock').checked = product ? Boolean(product.inStock) : true;
      document.getElementById('ed-desc').value = product ? (product.description || '') : '';
      document.getElementById('ed-manual-url').value = '';

      editorImages = product && Array.isArray(product.images)
        ? product.images.map(function (img) { return Object.assign({}, img); })
        : [];
      editorSpecs = product && Array.isArray(product.specs) && product.specs.length > 0
        ? product.specs.map(function (s) { return Object.assign({}, s); })
        : [{ label: '', value: '' }];

      renderEditorImages();
      renderEditorSpecs();
      document.getElementById('editor-modal-bg').classList.add('open');
    }

    function closeEditorModal() {
      document.getElementById('editor-modal-bg').classList.remove('open');
    }

    document.getElementById('add-product-btn').addEventListener('click', function () { openEditorModal(null); });
    document.getElementById('top-add-btn').addEventListener('click', function () { openEditorModal(null); });
    document.getElementById('editor-close').addEventListener('click', closeEditorModal);
    document.getElementById('ed-cancel-btn').addEventListener('click', closeEditorModal);
    document.getElementById('editor-modal-bg').addEventListener('click', function (e) {
      if (e.target === this) closeEditorModal();
    });

    document.getElementById('ed-add-spec-btn').addEventListener('click', function () {
      editorSpecs.push({ label: '', value: '' });
      renderEditorSpecs();
    });

    document.getElementById('ed-add-url-btn').addEventListener('click', function () {
      const input = document.getElementById('ed-manual-url');
      const url = (input.value || '').trim();
      if (!url) return;
      if (!isSafeHttpUrl(url)) {
        showEditorError('Image URL must start with https:// or http://');
        return;
      }
      showEditorError('');
      editorImages.push({
        imageId: 'ext_' + Date.now() + '_' + editorImages.length,
        url: url,
        thumbUrl: url,
        caption: '',
        provider: url.indexOf('ibb.co') !== -1 ? 'imgbb' : 'external',
      });
      input.value = '';
      renderEditorImages();
    });

    function readFileAsDataUrl(file) {
      return new Promise(function (resolve, reject) {
        const reader = new FileReader();
        reader.onload = function () { resolve(String(reader.result || '')); };
        reader.onerror = function () { reject(new Error('Failed to read ' + file.name)); };
        reader.readAsDataURL(file);
      });
    }

    document.getElementById('ed-files').addEventListener('change', async function (e) {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;
      if (!currentAccessToken) {
        showEditorError('Please sign in first to upload photos.');
        return;
      }
      showEditorError('');
      isUploadingImages = true;
      const statusEl = document.getElementById('ed-upload-status');
      const submitBtn = document.getElementById('ed-submit-btn');
      submitBtn.disabled = true;

      try {
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          statusEl.textContent = 'Uploading image ' + (i + 1) + ' of ' + files.length + ' to ImgBB...';
          statusEl.style.display = 'block';
          const dataUrl = await readFileAsDataUrl(f);
          const upRes = await fetch(API_SERVER + '/api/v1/uploads/imgbb', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + currentAccessToken,
            },
            body: JSON.stringify({
              clientId: CLIENT_ID,
              imageBase64: dataUrl,
              name: f.name.replace(/\\.[^.]+$/, ''),
            }),
          });
          const upData = await upRes.json();
          if (!upRes.ok) throw new Error(upData.error || 'ImgBB upload failed');
          editorImages.push({
            imageId: upData.image.imageId,
            url: upData.image.url,
            thumbUrl: upData.image.thumbUrl || upData.image.url,
            caption: '',
            provider: 'imgbb',
          });
          renderEditorImages();
        }
      } catch (err) {
        showEditorError(err && err.message ? err.message : 'ImgBB upload failed.');
      } finally {
        isUploadingImages = false;
        statusEl.style.display = 'none';
        submitBtn.disabled = false;
        e.target.value = '';
      }
    });

    document.getElementById('product-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!currentAccessToken) {
        showEditorError('Session expired. Please sign in again.');
        return;
      }
      if (isUploadingImages) return;
      showEditorError('');

      const submitBtn = document.getElementById('ed-submit-btn');
      submitBtn.disabled = true;
      submitBtn.textContent = editingProductId ? 'Updating...' : 'Saving...';

      const cleanedSpecs = editorSpecs
        .map(function (s) { return { label: (s.label || '').trim(), value: (s.value || '').trim() }; })
        .filter(function (s) { return s.label && s.value; });

      const payload = {
        clientId: CLIENT_ID,
        title: document.getElementById('ed-title').value.trim(),
        subtitle: document.getElementById('ed-subtitle').value.trim(),
        category: document.getElementById('ed-category').value.trim() || 'General',
        price: Number(document.getElementById('ed-price').value) || 0,
        currency: document.getElementById('ed-currency').value || 'INR',
        sku: document.getElementById('ed-sku').value.trim(),
        status: document.getElementById('ed-status').value === 'draft' ? 'draft' : 'published',
        inStock: document.getElementById('ed-instock').checked,
        description: document.getElementById('ed-desc').value.trim(),
        specs: cleanedSpecs,
        images: editorImages,
      };

      try {
        const endpoint = editingProductId
          ? API_SERVER + '/api/v1/products/' + encodeURIComponent(editingProductId)
          : API_SERVER + '/api/v1/products';
        const method = editingProductId ? 'PATCH' : 'POST';
        if (editingProductId) delete payload.clientId;

        const res = await fetch(endpoint, {
          method: method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + currentAccessToken,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save product');

        closeEditorModal();
        showStatus(editingProductId ? 'Product updated successfully.' : 'Product saved and published!');
        const refreshRes = await fetch(API_SERVER + '/api/v1/products?clientId=' + encodeURIComponent(CLIENT_ID), {
          headers: { Authorization: 'Bearer ' + currentAccessToken },
        });
        if (refreshRes.ok) {
          const refreshData = await refreshRes.json();
          managedProducts = refreshData.products || [];
          renderManagedProducts();
        }
      } catch (err) {
        showEditorError(err && err.message ? err.message : 'Unable to save product.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = editingProductId ? 'Update Product' : 'Save Product';
      }
    });

    async function deleteProduct(productId) {
      if (!currentAccessToken) return;
      showError('');
      try {
        const res = await fetch(API_SERVER + '/api/v1/products/' + encodeURIComponent(productId), {
          method: 'DELETE',
          headers: { Authorization: 'Bearer ' + currentAccessToken },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to delete product');
        showStatus('Product deleted.');
        managedProducts = managedProducts.filter(function (p) { return p.productId !== productId; });
        renderManagedProducts();
      } catch (err) {
        showError(err && err.message ? err.message : 'Unable to delete product.');
      }
    }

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

    async function startLogin() {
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
    }

    function handleSignOut() {
      currentAccessToken = null;
      managedProducts = [];
      try {
        localStorage.removeItem('vg_verifier_' + CLIENT_ID);
        localStorage.removeItem('vg_state_' + CLIENT_ID);
      } catch {}
      sessionStorage.clear();
      window.location.replace(REDIRECT_URI);
    }

    document.getElementById('auth-btn').addEventListener('click', startLogin);
    document.getElementById('gate-login-btn').addEventListener('click', startLogin);
    document.getElementById('logout-btn').addEventListener('click', handleSignOut);
    document.getElementById('switch-account-btn').addEventListener('click', handleSignOut);

    (async function init() {
      const params = new URLSearchParams(window.location.search);
      const oauthError = params.get('error');
      if (oauthError) {
        document.getElementById('gate-card').querySelector('p').textContent = params.get('error_description') || oauthError;
      }

      const code = params.get('code');
      const state = params.get('state');
      if (code) {
        const expectedState = sessionStorage.getItem('vg_state') || (function () { try { return localStorage.getItem('vg_state_' + CLIENT_ID); } catch { return null; } })();
        const verifier = sessionStorage.getItem('vg_verifier') || (function () { try { return localStorage.getItem('vg_verifier_' + CLIENT_ID); } catch { return null; } })();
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
            try {
              localStorage.removeItem('vg_verifier_' + CLIENT_ID);
              localStorage.removeItem('vg_state_' + CLIENT_ID);
            } catch {}
            sessionStorage.removeItem('vg_verifier');
            sessionStorage.removeItem('vg_state');

            if (tokenRes.ok && tokens.access_token) {
              currentAccessToken = tokens.access_token;
              window.history.replaceState({}, '', REDIRECT_URI);
              const uRes = await fetch(API_SERVER + '/api/v1/oauth/userinfo', {
                headers: { Authorization: 'Bearer ' + currentAccessToken },
              });
              const userInfo = await uRes.json();
              await loadAuthorizedProducts(userInfo);
            }
          } catch (err) {
            document.getElementById('gate-card').querySelector('p').textContent =
              err && err.message ? err.message : 'Sign-in callback failed.';
          }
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
  return buildPublicCatalogHtmlDemo(apiServerUrl, clientId, storeTitle);
}

export function buildPublicOsmViewerHtmlDemo(
  apiServerUrl: string,
  clientId: string,
  mapTitle = 'Public OpenStreetMap Directory'
): string {
  const cleanServer = apiServerUrl.replace(/\/+$/, '');
  const safeTitle = mapTitle.replace(/[<>&"]/g, '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Live OpenStreetMap</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="" />
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
    header { background: #ffffff; border-bottom: 1px solid #e2e8f0; padding: 14px 24px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; }
    .brand h1 { margin: 0; font-size: 18px; font-weight: 700; }
    .brand p { margin: 2px 0 0; font-size: 12px; color: #64748b; }
    .controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    input, select { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; background: #ffffff; }
    .layout { max-width: 1280px; margin: 0 auto; padding: 20px; display: grid; grid-template-columns: 360px 1fr; gap: 20px; }
    @media (max-width: 900px) { .layout { grid-template-columns: 1fr; } }
    .sidebar { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; max-height: 620px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
    .pin-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; cursor: pointer; transition: border-color 0.15s ease; }
    .pin-card:hover { border-color: #2563eb; background: #f8fafc; }
    .pin-title { font-size: 14px; font-weight: 700; margin: 0; }
    .pin-meta { font-size: 11px; color: #64748b; margin-top: 3px; }
    .pin-coords { font-size: 11px; font-family: ui-monospace, monospace; color: #475569; margin-top: 4px; }
    .pin-payload { margin-top: 6px; padding: 6px 8px; background: #f1f5f9; border-radius: 6px; font-size: 11px; font-family: ui-monospace, monospace; color: #0f172a; word-break: break-word; }
    #map { width: 100%; height: 620px; border-radius: 12px; border: 1px solid #e2e8f0; background: #e2e8f0; }
    .empty { text-align: center; padding: 28px 12px; color: #64748b; font-size: 13px; }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <h1 id="map-heading">${safeTitle}</h1>
      <p id="map-sub">Public OpenStreetMap Live Feed · Powered by VanguardAuth Geo API</p>
    </div>
    <div class="controls">
      <input id="search-box" type="search" placeholder="Search places, tags, or data..." />
      <select id="cat-select"><option value="All">All Categories</option></select>
    </div>
  </header>

  <main class="layout">
    <aside class="sidebar">
      <div style="font-size:12px;color:#475569;font-weight:600;" id="pin-count">Loading OpenStreetMap pins...</div>
      <div id="pin-list" style="display:flex;flex-direction:column;gap:10px;"></div>
    </aside>
    <div id="map"></div>
  </main>

  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
  <script>
    const API_SERVER = '${cleanServer}';
    const CLIENT_ID = '${clientId}';

    const map = L.map('map').setView([20.5937, 78.9629], 5);
    const osmTiles = L.tileLayer(API_SERVER + '/api/v1/public/maps/tiles/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    });
    let osmFallbackSet = false;
    osmTiles.on('tileerror', function () {
      if (!osmFallbackSet) {
        osmFallbackSet = true;
        osmTiles.setUrl('https://tile.openstreetmap.de/{z}/{x}/{y}.png');
      }
    });
    osmTiles.addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    let allLocations = [];
    const markerById = new Map();

    function buildPopupNode(loc) {
      const box = document.createElement('div');
      box.style.minWidth = '200px';
      box.style.fontFamily = 'system-ui, sans-serif';
      const title = document.createElement('div');
      title.style.fontWeight = '700';
      title.style.fontSize = '14px';
      title.textContent = loc.title;
      box.appendChild(title);

      const cat = document.createElement('div');
      cat.style.fontSize = '11px';
      cat.style.color = '#2563eb';
      cat.style.marginTop = '2px';
      cat.textContent = loc.category || 'General';
      box.appendChild(cat);

      if (loc.address) {
        const addr = document.createElement('div');
        addr.style.fontSize = '12px';
        addr.style.color = '#475569';
        addr.style.marginTop = '4px';
        addr.textContent = loc.address;
        box.appendChild(addr);
      }

      if (loc.description) {
        const desc = document.createElement('div');
        desc.style.fontSize = '12px';
        desc.style.marginTop = '4px';
        desc.textContent = loc.description;
        box.appendChild(desc);
      }

      if (loc.payload && Object.keys(loc.payload).length > 0) {
        const pre = document.createElement('pre');
        pre.style.background = '#f1f5f9';
        pre.style.padding = '6px';
        pre.style.borderRadius = '6px';
        pre.style.fontSize = '11px';
        pre.style.marginTop = '6px';
        pre.style.whiteSpace = 'pre-wrap';
        pre.textContent = JSON.stringify(loc.payload, null, 2);
        box.appendChild(pre);
      }
      return box;
    }

    function renderListAndMarkers() {
      const q = (document.getElementById('search-box').value || '').trim().toLowerCase();
      const cat = document.getElementById('cat-select').value || 'All';
      const filtered = allLocations.filter(function (loc) {
        const catOk = cat === 'All' || (loc.category || 'General') === cat;
        const txt = (loc.title + ' ' + loc.address + ' ' + loc.description + ' ' + JSON.stringify(loc.payload || {})).toLowerCase();
        return catOk && (!q || txt.includes(q));
      });

      document.getElementById('pin-count').textContent = filtered.length + ' OpenStreetMap locations';
      const list = document.getElementById('pin-list');
      list.textContent = '';
      markersLayer.clearLayers();
      markerById.clear();

      if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = 'No published locations matched your filter.';
        list.appendChild(empty);
        return;
      }

      const latLngs = [];
      filtered.forEach(function (loc) {
        const marker = L.circleMarker([loc.latitude, loc.longitude], {
          radius: 8,
          color: '#1d4ed8',
          fillColor: '#2563eb',
          fillOpacity: 0.85,
          weight: 2,
        }).bindPopup(buildPopupNode(loc));
        marker.addTo(markersLayer);
        markerById.set(loc.locationId, marker);
        latLngs.push([loc.latitude, loc.longitude]);

        const card = document.createElement('div');
        card.className = 'pin-card';
        card.addEventListener('click', function () {
          map.setView([loc.latitude, loc.longitude], 14);
          marker.openPopup();
        });

        const t = document.createElement('h3');
        t.className = 'pin-title';
        t.textContent = loc.title;
        card.appendChild(t);

        const m = document.createElement('div');
        m.className = 'pin-meta';
        m.textContent = (loc.category || 'General') + (loc.address ? ' · ' + loc.address : '');
        card.appendChild(m);

        const c = document.createElement('div');
        c.className = 'pin-coords';
        c.textContent = loc.latitude.toFixed(5) + ', ' + loc.longitude.toFixed(5);
        card.appendChild(c);

        if (loc.payload && Object.keys(loc.payload).length > 0) {
          const p = document.createElement('div');
          p.className = 'pin-payload';
          p.textContent = JSON.stringify(loc.payload);
          card.appendChild(p);
        }

        list.appendChild(card);
      });

      if (latLngs.length > 0) {
        map.fitBounds(L.latLngBounds(latLngs), { padding: [36, 36], maxZoom: 14 });
      }
    }

    async function loadPublicMap() {
      try {
        const res = await fetch(API_SERVER + '/api/v1/public/maps/locations?clientId=' + encodeURIComponent(CLIENT_ID));
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load locations');
        if (data.application && data.application.name) {
          document.getElementById('map-heading').textContent = data.application.name + ' — Live Map';
        }
        allLocations = Array.isArray(data.locations) ? data.locations : [];

        const cats = Array.from(new Set(allLocations.map(function (l) { return l.category || 'General'; })));
        const sel = document.getElementById('cat-select');
        cats.forEach(function (c) {
          const opt = document.createElement('option');
          opt.value = c;
          opt.textContent = c;
          sel.appendChild(opt);
        });
        renderListAndMarkers();
      } catch (err) {
        document.getElementById('pin-count').textContent = err && err.message ? err.message : 'Unable to fetch public map data';
      }
    }

    document.getElementById('search-box').addEventListener('input', renderListAndMarkers);
    document.getElementById('cat-select').addEventListener('change', renderListAndMarkers);
    loadPublicMap();
  </script>
</body>
</html>`;
}

export function buildSmartOsmCollectorHtmlDemo(
  apiServerUrl: string,
  clientId: string,
  portalTitle = 'Smart OpenStreetMap Collector (localStorage First + Direct Sync)'
): string {
  const cleanServer = apiServerUrl.replace(/\/+$/, '');
  const safeTitle = portalTitle.replace(/[<>&"]/g, '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="" />
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
    .wrap { max-width: 1220px; margin: 0 auto; padding: 24px 20px; }
    .bar { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
    h1 { margin: 0; font-size: 19px; font-weight: 700; }
    .sub { font-size: 12px; color: #64748b; margin-top: 3px; }
    .grid { display: grid; grid-template-columns: 400px 1fr; gap: 20px; align-items: start; }
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; }
    label { display: block; font-size: 12px; font-weight: 600; color: #334155; margin: 10px 0 4px; }
    input, textarea, select { width: 100%; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; }
    button { background: #2563eb; color: #ffffff; border: 0; padding: 9px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; }
    button.secondary { background: #0f172a; }
    button.ghost { background: #f1f5f9; color: #0f172a; }
    #map { width: 100%; height: 520px; border-radius: 12px; border: 1px solid #e2e8f0; }
    .status { font-size: 12px; padding: 10px 12px; border-radius: 8px; margin-top: 10px; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; }
    .err { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
    .ok { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="bar">
      <div>
        <h1>${safeTitle}</h1>
        <div class="sub">Step 1: Checks site localStorage · Step 2: Syncs existing data if found · Step 3: Saves all new pins directly</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <button id="login-btn" type="button">Sign In with VanguardAuth</button>
      </div>
    </div>

    <div class="grid">
      <div class="card">
        <label>localStorage Key to Inspect First</label>
        <input id="ls-key" value="osm_places" />

        <label>Optional API Key (or Sign In with VanguardAuth above)</label>
        <input id="api-key-input" type="password" placeholder="vg_live_... (optional if signed in)" />

        <div style="display:flex;gap:8px;margin-top:10px;">
          <button id="sync-btn" type="button" class="secondary" style="flex:1;">Run localStorage Check &amp; Sync</button>
        </div>

        <div id="sync-banner" class="status" style="display:none;"></div>

        <hr style="border:0;border-top:1px solid #e2e8f0;margin:16px 0;" />

        <div style="font-size:14px;font-weight:700;">Add OpenStreetMap Pin (Click Map or Enter Coordinates)</div>
        <form id="pin-form">
          <label>Title / Name</label>
          <input id="p-title" required placeholder="Central Warehouse" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div>
              <label>Latitude</label>
              <input id="p-lat" type="number" step="any" required value="28.6139" />
            </div>
            <div>
              <label>Longitude</label>
              <input id="p-lng" type="number" step="any" required value="77.2090" />
            </div>
          </div>
          <label>Category</label>
          <input id="p-cat" value="Store" />
          <label>Address</label>
          <input id="p-addr" placeholder="Connaught Place, New Delhi" />
          <label>Custom JSON Data (Any fields from any project)</label>
          <textarea id="p-payload" rows="3">{"openHours":"9AM - 9PM","delivery":true}</textarea>
          <button type="submit" style="width:100%;margin-top:12px;">Save Directly to Backend</button>
        </form>
      </div>

      <div>
        <div id="map"></div>
      </div>
    </div>
  </div>

  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
  <script>
    const API_SERVER = '${cleanServer}';
    const CLIENT_ID = '${clientId}';
    const REDIRECT_URI = window.location.origin + window.location.pathname;
    let bearerToken = '';

    const map = L.map('map').setView([28.6139, 77.2090], 11);
    const osmTiles = L.tileLayer(API_SERVER + '/api/v1/public/maps/tiles/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    });
    let osmFallbackSet = false;
    osmTiles.on('tileerror', function () {
      if (!osmFallbackSet) {
        osmFallbackSet = true;
        osmTiles.setUrl('https://tile.openstreetmap.de/{z}/{x}/{y}.png');
      }
    });
    osmTiles.addTo(map);
    const layer = L.layerGroup().addTo(map);

    map.on('click', function (e) {
      document.getElementById('p-lat').value = e.latlng.lat.toFixed(6);
      document.getElementById('p-lng').value = e.latlng.lng.toFixed(6);
    });

    function showStatus(msg, cls) {
      const el = document.getElementById('sync-banner');
      el.style.display = 'block';
      el.className = 'status ' + (cls || '');
      el.textContent = msg;
    }

    function authHeaders() {
      const apiKey = document.getElementById('api-key-input').value.trim();
      const h = { 'Content-Type': 'application/json' };
      if (bearerToken) h['Authorization'] = 'Bearer ' + bearerToken;
      else if (apiKey) h['x-api-key'] = apiKey;
      return h;
    }

    function renderPins(locations) {
      layer.clearLayers();
      locations.forEach(function (loc) {
        const div = document.createElement('div');
        div.textContent = loc.title + ' (' + loc.source + ')';
        L.circleMarker([loc.latitude, loc.longitude], { radius: 8, color: '#1d4ed8', fillColor: '#2563eb', fillOpacity: 0.85 })
          .bindPopup(div)
          .addTo(layer);
      });
    }

    async function runSmartSync() {
      const lsKey = document.getElementById('ls-key').value.trim() || 'osm_places';
      let localItems = [];
      let found = false;
      try {
        const raw = localStorage.getItem(lsKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            localItems = parsed;
            found = true;
          }
        }
      } catch {}

      const res = await fetch(API_SERVER + '/api/v1/maps/locations/sync', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          clientId: CLIENT_ID,
          localStorageFound: found,
          localStorageKey: lsKey,
          items: localItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showStatus(data.error || 'Sync failed (sign in or enter x-api-key)', 'err');
        return;
      }
      if (data.mode === 'migrated_local_storage_then_direct') {
        localStorage.removeItem(lsKey);
        localStorage.setItem(lsKey + '_migrated', 'true');
        showStatus('Imported ' + data.migratedCount + ' pins from localStorage -> now saving directly to backend!', 'ok');
      } else {
        showStatus('localStorage was empty -> direct backend storage is active!', 'ok');
      }
      renderPins(data.locations || []);
    }

    document.getElementById('sync-btn').addEventListener('click', runSmartSync);

    document.getElementById('pin-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      let payload = {};
      try {
        const rawP = document.getElementById('p-payload').value.trim();
        if (rawP) payload = JSON.parse(rawP);
      } catch {
        showStatus('Custom JSON Data must be valid JSON', 'err');
        return;
      }
      const res = await fetch(API_SERVER + '/api/v1/maps/locations', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          clientId: CLIENT_ID,
          title: document.getElementById('p-title').value.trim(),
          category: document.getElementById('p-cat').value.trim() || 'General',
          latitude: Number(document.getElementById('p-lat').value),
          longitude: Number(document.getElementById('p-lng').value),
          address: document.getElementById('p-addr').value.trim(),
          payload: payload,
          source: 'direct_api',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showStatus(data.error || 'Save failed', 'err');
        return;
      }
      showStatus('Saved directly to OpenStreetMap backend: ' + data.location.title, 'ok');
      await runSmartSync();
    });

    // OAuth PKCE Login helper
    function b64u(bytes) {
      let b = '';
      for (let i = 0; i < bytes.length; i++) b += String.fromCharCode(bytes[i]);
      return btoa(b).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
    }
    document.getElementById('login-btn').addEventListener('click', async function () {
      const arr = new Uint8Array(32);
      crypto.getRandomValues(arr);
      const verifier = b64u(arr);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      const challenge = b64u(new Uint8Array(digest));
      sessionStorage.setItem('vg_osm_verifier', verifier);
      const authUrl = new URL(API_SERVER + '/oauth/authorize');
      authUrl.searchParams.set('client_id', CLIENT_ID);
      authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid profile email');
      authUrl.searchParams.set('code_challenge', challenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      window.location.assign(authUrl.toString());
    });

    (async function () {
      const code = new URLSearchParams(window.location.search).get('code');
      const verifier = sessionStorage.getItem('vg_osm_verifier');
      if (code && verifier) {
        const r = await fetch(API_SERVER + '/api/v1/oauth/token', {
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
        const t = await r.json();
        if (r.ok && t.access_token) {
          bearerToken = t.access_token;
          window.history.replaceState({}, '', REDIRECT_URI);
          document.getElementById('login-btn').textContent = 'Signed In';
          await runSmartSync();
        }
      }
    })();
  </script>
</body>
</html>`;
}
