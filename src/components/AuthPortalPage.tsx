import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Mail, ShieldAlert } from 'lucide-react';
import { platformApi } from '../lib/api.ts';
import {
  auth,
  createUserWithEmailAndPassword,
  firebaseProjectId,
  googleProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  syncUserProfileToFirestore,
  updateProfile,
} from '../lib/firebase.ts';
import type { OAuthClientMetadata, UserProfile } from '../types/platform.ts';

interface OAuthRequestParams {
  client_id: string;
  redirect_uri: string;
  response_type: string;
  scope?: string;
  state?: string;
  nonce?: string;
  code_challenge?: string;
  code_challenge_method?: 'S256' | 'plain' | '';
}

interface AuthPortalPageProps {
  user: UserProfile | null;
  oauthParams: OAuthRequestParams | null;
  onAuthenticated: () => Promise<void>;
  onOAuthSuccessRedirect: (redirectUrl: string) => void;
  onDone: () => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthPortalPage: React.FC<AuthPortalPageProps> = ({
  user,
  oauthParams,
  onAuthenticated,
  onOAuthSuccessRedirect,
  onDone,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'user' | 'developer'>('developer');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [clientMeta, setClientMeta] = useState<OAuthClientMetadata | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [mismatchMeta, setMismatchMeta] = useState<OAuthClientMetadata | null>(null);

  useEffect(() => {
    if (!oauthParams?.client_id) {
      setClientMeta(null);
      setClientError(null);
      setMismatchMeta(null);
      return;
    }
    platformApi
      .getOAuthClient(oauthParams.client_id)
      .then((meta) => {
        const isHttp = isHttpUrlFrontend(oauthParams.redirect_uri);
        const allowed =
          isHttp &&
          (meta.allowAnyRedirectUri ||
            isRedirectUriAllowedFrontend(meta.redirectUris, oauthParams.redirect_uri));
        if (!allowed) {
          setMismatchMeta(meta);
          setClientMeta(null);
          setClientError(
            `The requested redirect_uri (${oauthParams.redirect_uri}) is not on "${meta.name}" (${meta.clientId}) allowlist.`
          );
        } else {
          setMismatchMeta(null);
          setClientMeta(meta);
          setClientError(null);
        }
      })
      .catch((err) => {
        setMismatchMeta(null);
        setClientError(err instanceof Error ? err.message : 'Invalid OAuth client_id.');
      });
  }, [oauthParams]);

  const handleAllowRedirectUriAndContinue = async () => {
    if (!mismatchMeta || !oauthParams) return;
    setBusy(true);
    setError(null);
    try {
      const nextUris = Array.from(new Set([...mismatchMeta.redirectUris, oauthParams.redirect_uri]));
      let fallbackWebsiteUrl = mismatchMeta.websiteUrl;
      if (!fallbackWebsiteUrl) {
        try {
          fallbackWebsiteUrl = new URL(oauthParams.redirect_uri).origin;
        } catch {
          fallbackWebsiteUrl = '';
        }
      }
      await platformApi.updateApplication(mismatchMeta.appId, {
        websiteUrl: fallbackWebsiteUrl || undefined,
        redirectUris: nextUris,
      });

      const res = await platformApi.authorizeOAuth({
        client_id: oauthParams.client_id,
        redirect_uri: oauthParams.redirect_uri,
        response_type: 'code',
        scope: oauthParams.scope || 'openid profile email',
        state: oauthParams.state,
        nonce: oauthParams.nonce,
        code_challenge: oauthParams.code_challenge,
        code_challenge_method: oauthParams.code_challenge_method,
      });
      onOAuthSuccessRedirect(res.redirectUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add redirect URI.');
    } finally {
      setBusy(false);
    }
  };

  const completeOAuthAndRedirectBack = async () => {
    if (!oauthParams || clientError) return;
    const res = await platformApi.authorizeOAuth({
      client_id: oauthParams.client_id,
      redirect_uri: oauthParams.redirect_uri,
      response_type: 'code',
      scope: oauthParams.scope || 'openid profile email',
      state: oauthParams.state,
      nonce: oauthParams.nonce,
      code_challenge: oauthParams.code_challenge,
      code_challenge_method: oauthParams.code_challenge_method,
    });
    onOAuthSuccessRedirect(res.redirectUrl);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      if (mode === 'forgot') {
        await sendPasswordResetEmail(auth, email.trim());
        setNotice('Password reset instructions sent if an account exists for that email.');
        return;
      }

      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() });
          await cred.user.getIdToken(true);
        }
        await sendEmailVerification(cred.user).catch(() => {});
        await platformApi.syncSession();
        await platformApi.updateProfile({
          role,
          displayName: displayName.trim() || undefined,
        });
        await syncUserProfileToFirestore({
          uid: cred.user.uid,
          email: cred.user.email || email.trim(),
          displayName: displayName.trim() || email.split('@')[0],
          role,
          emailVerified: cred.user.emailVerified,
        });
        await onAuthenticated();
        if (oauthParams && !clientError) {
          await completeOAuthAndRedirectBack();
        } else if (!oauthParams) {
          onDone();
        }
        return;
      }

      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await platformApi.syncSession();
      await syncUserProfileToFirestore({
        uid: cred.user.uid,
        email: cred.user.email || email.trim(),
        displayName: cred.user.displayName || email.split('@')[0],
        role: 'developer',
        emailVerified: cred.user.emailVerified,
      });
      await onAuthenticated();
      if (oauthParams && !clientError) {
        await completeOAuthAndRedirectBack();
      } else if (!oauthParams) {
        onDone();
      }
    } catch (err: any) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await platformApi.syncSession();
      await syncUserProfileToFirestore({
        uid: cred.user.uid,
        email: cred.user.email || '',
        displayName: cred.user.displayName || 'Google User',
        role: 'developer',
        emailVerified: cred.user.emailVerified,
      });
      await onAuthenticated();
      if (oauthParams && !clientError) {
        await completeOAuthAndRedirectBack();
      } else if (!oauthParams) {
        onDone();
      }
    } catch (err: any) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApproveOAuthConsent = async () => {
    if (!oauthParams || !clientMeta) return;
    setBusy(true);
    setError(null);
    try {
      const res = await platformApi.authorizeOAuth({
        client_id: oauthParams.client_id,
        redirect_uri: oauthParams.redirect_uri,
        response_type: 'code',
        scope: oauthParams.scope || 'openid profile email',
        state: oauthParams.state,
        nonce: oauthParams.nonce,
        code_challenge: oauthParams.code_challenge,
        code_challenge_method: oauthParams.code_challenge_method,
      });
      onOAuthSuccessRedirect(res.redirectUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to issue authorization code.');
    } finally {
      setBusy(false);
    }
  };

  // OAuth Consent Screen when user is already authenticated
  if (oauthParams && user) {
    return (
      <main className="max-w-lg mx-auto px-6 py-14">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              VanguardAuth Central Consent · OAuth 2.0 + PKCE
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {clientMeta ? `Authorize ${clientMeta.name}` : 'Authorization Request'}
            </h1>
            {clientMeta && (
              <div className="space-y-1">
                <p className="text-sm text-slate-600">
                  <span className="font-mono text-xs text-slate-500">
                    {clientMeta.websiteUrl || clientMeta.clientId}
                  </span>{' '}
                  wants to verify your identity.
                </p>
                <p className="text-xs text-slate-500 font-mono break-all">
                  Return URL: {oauthParams.redirect_uri}
                </p>
              </div>
            )}
          </div>

          {clientError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800 space-y-3">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{clientError}</span>
              </div>
              {mismatchMeta && (
                <div className="text-xs font-mono bg-white/80 border border-red-200 rounded p-2.5 space-y-1 text-slate-800 break-all">
                  <div>
                    <strong>Client ID:</strong> {mismatchMeta.clientId}
                  </div>
                  <div>
                    <strong>Registered URIs:</strong> {mismatchMeta.redirectUris.join(', ')}
                  </div>
                </div>
              )}
              {mismatchMeta && mismatchMeta.clientId === 'app_mywebsite_sandbox' && (
                <p className="text-xs text-red-900">
                  Tip: <code className="font-mono">app_mywebsite_sandbox</code> is read-only. Create
                  your own app in <strong>Developer Console</strong>, add your Vercel/localhost URL
                  there, and update <code className="font-mono">CLIENT_ID</code> in your HTML file.
                </p>
              )}
              {mismatchMeta && user && mismatchMeta.ownerUid === user.uid && (
                <div className="space-y-2 pt-1">
                  <p className="text-xs text-red-900">
                    The redirect is working properly, but <code className="font-mono">{oauthParams.redirect_uri}</code> wasn&apos;t added to <strong>{mismatchMeta.name}</strong>&apos;s Registered URIs yet. Click below to allow it now:
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAllowRedirectUriAndContinue}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                  >
                    {busy ? 'Adding URL...' : `Allow ${oauthParams.redirect_uri} & Continue`}
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
              {error}
            </div>
          )}

          {clientMeta && !clientError && (
            <>
              <div className="border-t border-b border-slate-200 py-4 space-y-3">
                <div className="text-xs font-medium text-slate-500">Signed in as</div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{user.displayName}</div>
                    <div className="text-xs text-slate-500">{user.email}</div>
                  </div>
                  <span className="text-xs font-mono text-slate-500">{user.role}</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500">Requested Scopes</div>
                <ul className="space-y-2 text-sm text-slate-700">
                  {(oauthParams.scope || 'openid profile email').split(' ').map((s) => (
                    <li key={s} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-mono text-xs text-slate-900">{s}</span>
                      <span className="text-slate-500 text-xs">
                        {s === 'openid'
                          ? 'Verify identity via RS256 ID Token'
                          : s === 'profile'
                            ? 'Read display name and account role'
                            : 'Read verified email address'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleApproveOAuthConsent}
                    className="flex-1 py-2.5 px-4 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {busy ? 'Redirecting back...' : `Continue as ${user.displayName}`}
                  </button>
                  <button
                    type="button"
                    onClick={onDone}
                    className="py-2.5 px-4 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await signOut(auth);
                    await onAuthenticated();
                  }}
                  className="w-full py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Use a different account
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-md mx-auto px-6 py-12">
      <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <KeyRound className="w-3.5 h-3.5 text-blue-600" />
            <span>
              {oauthParams
                ? `Sign in to continue to ${clientMeta?.name || oauthParams.client_id}`
                : 'Centralized Identity Portal'}
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {oauthParams
              ? `Sign in to ${clientMeta?.name || 'Application'}`
              : mode === 'login'
                ? 'Sign in to VanguardAuth'
                : mode === 'register'
                  ? 'Create your account'
                  : 'Reset your password'}
          </h1>
          {oauthParams && (
            <p className="text-xs text-slate-500 font-mono break-all pt-1">
              Returns to: {oauthParams.redirect_uri}
            </p>
          )}
        </div>

        {oauthParams && clientError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 leading-relaxed">
            {clientError}
          </div>
        )}

        {/* Mode Switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setNotice(null);
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
              setNotice(null);
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('forgot');
              setError(null);
              setNotice(null);
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'forgot' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Forgot Password
          </button>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 leading-relaxed space-y-2">
            <div>{error}</div>
            {error.includes(`${firebaseProjectId}/authentication/providers`) && (
              <a
                href={`https://console.firebase.google.com/project/${firebaseProjectId}/authentication/providers`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block font-semibold text-blue-700 underline hover:text-blue-900"
              >
                Open {firebaseProjectId} Sign-in Providers &rarr;
              </a>
            )}
          </div>
        )}
        {notice && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 leading-relaxed">
            {notice}
          </div>
        )}

        {/* Primary Google Authentication */}
        <button
          type="button"
          disabled={busy}
          onClick={handleGoogleLogin}
          className="w-full py-2.5 px-4 border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-slate-200" />
          <span className="px-3 text-xs text-slate-400">or with email</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Account Type</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'user' | 'developer')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="developer">Developer (Create Apps &amp; API Keys)</option>
                  <option value="user">Standard End User</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="developer@company.com"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Mail className="w-4 h-4" />
            <span>
              {busy
                ? 'Processing...'
                : mode === 'login'
                  ? 'Sign In with Email'
                  : mode === 'register'
                    ? 'Create Account'
                    : 'Send Password Reset Link'}
            </span>
          </button>
        </form>
      </div>
    </main>
  );
};

function formatFirebaseAuthError(err: any): string {
  const code = err?.code || '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'your-domain.com';

  if (code === 'auth/unauthorized-domain') {
    return `Domain "${hostname}" is not authorized in Firebase project "${firebaseProjectId}". Open https://console.firebase.google.com/project/${firebaseProjectId}/authentication/settings -> Authorized domains -> Add domain "${hostname}".`;
  }
  if (code === 'auth/operation-not-allowed') {
    return `Email/Password sign-in is disabled in Firebase project "${firebaseProjectId}". Notice: if you enabled Email/Password in a different project (like sasAPP), switch to "${firebaseProjectId}" in Firebase Console first and enable Email/Password at https://console.firebase.google.com/project/${firebaseProjectId}/authentication/providers`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the Google Sign-In popup. Allow popups for this site and try again.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google Sign-In popup was closed before finishing.';
  }
  return err instanceof Error ? err.message : 'Authentication failed.';
}

function isHttpUrlFrontend(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isRedirectUriAllowedFrontend(registeredUris: string[], requestedUri: string): boolean {
  if (registeredUris.includes(requestedUri)) return true;
  try {
    const reqUrl = new URL(requestedUri);
    const reqNorm = `${reqUrl.origin}${reqUrl.pathname.replace(/\/+$/, '') || '/'}${reqUrl.search}`;
    return registeredUris.some((reg) => {
      try {
        const regUrl = new URL(reg);
        const regNorm = `${regUrl.origin}${regUrl.pathname.replace(/\/+$/, '') || '/'}${regUrl.search}`;
        return regNorm === reqNorm;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

