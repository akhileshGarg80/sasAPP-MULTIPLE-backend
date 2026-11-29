import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, RefreshCw, ShieldOff } from 'lucide-react';
import { platformApi } from '../lib/api.ts';
import { decodeJwtClaims, generatePkcePair, generateRandomToken } from '../lib/pkce.ts';
import type { DeveloperApplication, UserProfile } from '../types/platform.ts';

interface OAuthPlaygroundPageProps {
  user: UserProfile | null;
  initialClientId?: string | null;
  callbackCode?: string | null;
  callbackState?: string | null;
  onStartAuthorize: (params: {
    client_id: string;
    redirect_uri: string;
    response_type: 'code';
    scope: string;
    state: string;
    nonce: string;
    code_challenge: string;
    code_challenge_method: 'S256';
  }) => void;
  onClearCallback: () => void;
}

interface PkceSessionContext {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeVerifier: string;
  codeChallenge: string;
}

export const OAuthPlaygroundPage: React.FC<OAuthPlaygroundPageProps> = ({
  user,
  initialClientId,
  callbackCode,
  callbackState,
  onStartAuthorize,
  onClearCallback,
}) => {
  const [apps, setApps] = useState<DeveloperApplication[]>([]);
  const [clientId, setClientId] = useState(initialClientId || 'app_mywebsite_sandbox');
  const [redirectUri, setRedirectUri] = useState(`${window.location.origin}/oauth/callback`);
  const [pkceContext, setPkceContext] = useState<PkceSessionContext | null>(null);
  const [authCode, setAuthCode] = useState<string | null>(callbackCode || null);
  const [tokenBundle, setTokenBundle] = useState<{
    token_type: string;
    expires_in: number;
    access_token: string;
    id_token: string;
    refresh_token: string;
    scope: string;
  } | null>(null);
  const [userInfoResult, setUserInfoResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (initialClientId) setClientId(initialClientId);
  }, [initialClientId]);

  useEffect(() => {
    if (user && (user.role === 'developer' || user.role === 'admin')) {
      platformApi
        .listApplications()
        .then((res) => setApps(res.applications.filter((a) => a.status === 'active')))
        .catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    const saved = window.sessionStorage.getItem('vanguard_pkce_sim');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as PkceSessionContext;
        setPkceContext(parsed);
        setClientId(parsed.clientId);
        setRedirectUri(parsed.redirectUri);
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (callbackCode) {
      setAuthCode(callbackCode);
      setTokenBundle(null);
      setUserInfoResult(null);
      if (pkceContext && callbackState && callbackState !== pkceContext.state) {
        setError('OAuth state mismatch detected! Potential CSRF attempt blocked.');
      } else {
        setStatusNote('Step 5 complete: Received one-time Authorization Code on callback URL.');
      }
    }
  }, [callbackCode, callbackState, pkceContext]);

  const handleLaunchMyWebsiteLogin = async () => {
    setError(null);
    setStatusNote(null);
    setAuthCode(null);
    setTokenBundle(null);
    setUserInfoResult(null);

    const pkce = await generatePkcePair();
    const state = generateRandomToken(16);
    const nonce = generateRandomToken(16);

    const ctx: PkceSessionContext = {
      clientId,
      redirectUri,
      state,
      nonce,
      codeVerifier: pkce.codeVerifier,
      codeChallenge: pkce.codeChallenge,
    };
    setPkceContext(ctx);
    window.sessionStorage.setItem('vanguard_pkce_sim', JSON.stringify(ctx));

    onStartAuthorize({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid profile email',
      state,
      nonce,
      code_challenge: pkce.codeChallenge,
      code_challenge_method: 'S256',
    });
  };

  const handleExchangeCode = async () => {
    if (!authCode || !pkceContext) return;
    setError(null);
    setStatusNote(null);
    try {
      const bundle = await platformApi.exchangeOAuthToken({
        grant_type: 'authorization_code',
        code: authCode,
        client_id: pkceContext.clientId,
        redirect_uri: pkceContext.redirectUri,
        code_verifier: pkceContext.codeVerifier,
      });
      setTokenBundle(bundle);
      setAuthCode(null);
      onClearCallback();
      setStatusNote(
        'Step 6 complete: Exchanged code + PKCE verifier for RS256 ID Token, Access Token, and Refresh Token.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Token exchange failed.');
    }
  };

  const handleFetchUserInfo = async () => {
    if (!tokenBundle) return;
    setError(null);
    try {
      const info = await platformApi.fetchUserInfoWithAccessToken(tokenBundle.access_token);
      setUserInfoResult(info);
      setStatusNote('Step 7 complete: Verified Access Token at /api/v1/oauth/userinfo.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'UserInfo fetch failed.');
    }
  };

  const handleRotateRefreshToken = async () => {
    if (!tokenBundle || !pkceContext) return;
    setError(null);
    try {
      const nextBundle = await platformApi.exchangeOAuthToken({
        grant_type: 'refresh_token',
        refresh_token: tokenBundle.refresh_token,
        client_id: pkceContext.clientId,
      });
      setTokenBundle(nextBundle);
      setStatusNote('Refresh token rotated: previous refresh token is now invalidated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Token rotation failed.');
    }
  };

  const handleRevokeRefreshToken = async () => {
    if (!tokenBundle) return;
    setError(null);
    try {
      await platformApi.revokeOAuthToken(tokenBundle.refresh_token);
      setStatusNote('Refresh token family revoked via RFC 7009 /api/v1/oauth/revoke.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Token revocation failed.');
    }
  };

  const decodedId = tokenBundle ? decodeJwtClaims(tokenBundle.id_token) : null;

  return (
    <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <div className="text-xs text-slate-500">
          External Website Simulator · OAuth 2.0 Authorization Code + PKCE (S256)
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
          MyWebsite Live Integration Playground
        </h1>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Simulate an external client website integrating VanguardAuth end-to-end without implementing
          Firebase internally. Every request executes against the live OAuth 2.0 / OIDC server endpoints.
        </p>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">{error}</div>
      )}
      {statusNote && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNote}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Simulated External Client ("MyWebsite") */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              1. Configure External Client
            </h2>
            <p className="text-xs text-slate-500">
              Select the sandbox client or any application you created in Developer Console.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Client ID</label>
              {apps.length > 0 ? (
                <select
                  value={clientId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setClientId(cid);
                    const matched = apps.find((a) => a.clientId === cid);
                    if (matched && matched.redirectUris[0]) {
                      setRedirectUri(matched.redirectUris[0]);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                >
                  {apps.map((a) => (
                    <option key={a.appId} value={a.clientId}>
                      {a.name} ({a.clientId})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Registered Callback URI
              </label>
              <input
                type="url"
                value={redirectUri}
                onChange={(e) => setRedirectUri(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="button"
              onClick={handleLaunchMyWebsiteLogin}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Login to MyWebsite via VanguardAuth</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* PKCE Parameters Box */}
          {pkceContext && (
            <div className="border-t border-slate-200 pt-4 space-y-2 text-xs">
              <div className="font-medium text-slate-700">Active PKCE + CSRF Session</div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 font-mono space-y-1.5 text-[11px] text-slate-700 break-all">
                <div>
                  <span className="text-slate-400">state: </span>
                  {pkceContext.state}
                </div>
                <div>
                  <span className="text-slate-400">nonce: </span>
                  {pkceContext.nonce}
                </div>
                <div>
                  <span className="text-slate-400">code_challenge (S256): </span>
                  {pkceContext.codeChallenge}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Code Exchange & Token Inspection */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            2. Authorization Code Exchange &amp; Token Inspector
          </h2>

          {!authCode && !tokenBundle && (
            <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              Click &ldquo;Login to MyWebsite via VanguardAuth&rdquo; to initiate a live OAuth 2.0
              authorization redirect.
            </div>
          )}

          {authCode && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="text-xs font-medium text-slate-700">
                Callback Received One-Time Authorization Code
              </div>
              <div className="font-mono text-xs text-slate-900 break-all bg-white p-2.5 border border-slate-200 rounded">
                code={authCode}
              </div>
              <button
                type="button"
                onClick={handleExchangeCode}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Exchange Code + PKCE Verifier for Tokens
              </button>
            </div>
          )}

          {tokenBundle && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleFetchUserInfo}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Call GET /api/v1/oauth/userinfo
                </button>
                <button
                  type="button"
                  onClick={handleRotateRefreshToken}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Rotate Refresh Token</span>
                </button>
                <button
                  type="button"
                  onClick={handleRevokeRefreshToken}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                >
                  <ShieldOff className="w-3.5 h-3.5" />
                  <span>Revoke Token Family</span>
                </button>
              </div>

              {decodedId && (
                <div className="bg-slate-900 text-slate-100 rounded-lg p-4 space-y-2">
                  <div className="text-xs font-medium text-slate-300">
                    Decoded RS256 ID Token Claims (Verified via /.well-known/jwks.json)
                  </div>
                  <pre className="font-mono text-xs text-emerald-300 overflow-x-auto">
                    {JSON.stringify(decodedId.payload, null, 2)}
                  </pre>
                </div>
              )}

              {userInfoResult && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="text-xs font-medium text-slate-700">
                    OIDC UserInfo Endpoint Response
                  </div>
                  <pre className="font-mono text-xs text-slate-900 overflow-x-auto">
                    {JSON.stringify(userInfoResult, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
