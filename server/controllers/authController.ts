import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { firebaseConfig } from '../config/env.ts';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataStore } from '../repositories/dataStore.ts';
import { recordAuditEvent } from '../services/auditAndAnalyticsService.ts';
import {
  firebaseRestConfirmPasswordReset,
  firebaseRestSendEmailVerification,
  firebaseRestSendPasswordReset,
  firebaseRestSignIn,
  firebaseRestSignUp,
  firebaseRestVerifyEmailOob,
  verifyFirebaseIdToken,
} from '../services/firebaseAuthService.ts';
import {
  checkBruteForceLockout,
  clearFailedLoginAttempts,
  recordFailedLoginAttempt,
} from '../services/rateLimitService.ts';

export async function registerUser(req: Request, res: Response): Promise<void> {
  const { email, password, displayName, role } = req.body as {
    email: string;
    password: string;
    displayName: string;
    role?: 'user' | 'developer';
  };
  const ip = req.ip || '';
  const ua = req.headers['user-agent'] || '';

  try {
    const identity = await firebaseRestSignUp(email, password, displayName);
    const now = new Date().toISOString();
    const assignedRole = role === 'developer' ? 'developer' : 'user';

    const profile = await dataStore.upsertUser({
      uid: identity.localId,
      email: identity.email.toLowerCase(),
      displayName: displayName.trim(),
      photoURL: '',
      role: assignedRole,
      emailVerified: false,
      preferences: { theme: 'light', securityAlerts: true, mfaEnforced: false },
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const sessionId = `sess_${crypto.randomBytes(12).toString('hex')}`;
    await dataStore.saveSession({
      sessionId,
      uid: profile.uid,
      clientId: 'central-portal',
      userAgent: ua,
      ipAddress: ip,
      active: true,
      lastSeenAt: now,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      createdAt: now,
    });

    await recordAuditEvent({
      actorUid: profile.uid,
      eventType: 'auth.register',
      outcome: 'success',
      ipAddress: ip,
      userAgent: ua,
      details: { email: profile.email, role: profile.role },
    });

    res.status(201).json({
      user: profile,
      sessionId,
      idToken: identity.idToken,
      refreshToken: identity.refreshToken,
      expiresIn: Number(identity.expiresIn),
    });
  } catch (err: any) {
    await recordAuditEvent({
      actorUid: 'anonymous',
      eventType: 'auth.register',
      outcome: 'failure',
      ipAddress: ip,
      userAgent: ua,
      details: { email, reason: err?.message || 'Registration error' },
    });
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Registration failed.',
      code: err?.errorCode || 'registration_failed',
    });
  }
}

export async function loginUser(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as { email: string; password: string };
  const ip = req.ip || '';
  const ua = req.headers['user-agent'] || '';

  const lock = checkBruteForceLockout(email);
  if (lock.locked) {
    await recordAuditEvent({
      actorUid: 'anonymous',
      eventType: 'auth.login',
      outcome: 'blocked',
      ipAddress: ip,
      userAgent: ua,
      details: { email, reason: 'brute_force_lockout', retryAfterSeconds: lock.retryAfterSeconds },
    });
    res.status(429).json({
      error: `Account temporarily locked due to repeated failed attempts. Retry in ${lock.retryAfterSeconds}s.`,
      code: 'account_locked',
    });
    return;
  }

  try {
    const identity = await firebaseRestSignIn(email, password);
    clearFailedLoginAttempts(email);

    const decoded = await verifyFirebaseIdToken(identity.idToken);
    const existing = await dataStore.findUserByUid(identity.localId);
    const now = new Date().toISOString();

    const profile = await dataStore.upsertUser({
      uid: identity.localId,
      email: identity.email.toLowerCase(),
      displayName: existing?.displayName || identity.displayName || email.split('@')[0],
      photoURL: existing?.photoURL || '',
      role: existing?.role || 'developer',
      emailVerified: Boolean(decoded.email_verified),
      preferences: existing?.preferences || {
        theme: 'light',
        securityAlerts: true,
        mfaEnforced: false,
      },
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: now,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });

    const sessionId = `sess_${crypto.randomBytes(12).toString('hex')}`;
    await dataStore.saveSession({
      sessionId,
      uid: profile.uid,
      clientId: 'central-portal',
      userAgent: ua,
      ipAddress: ip,
      active: true,
      lastSeenAt: now,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      createdAt: now,
    });

    await recordAuditEvent({
      actorUid: profile.uid,
      eventType: 'auth.login',
      outcome: 'success',
      ipAddress: ip,
      userAgent: ua,
      details: { provider: 'password' },
    });

    res.json({
      user: profile,
      sessionId,
      idToken: identity.idToken,
      refreshToken: identity.refreshToken,
      expiresIn: Number(identity.expiresIn),
    });
  } catch (err: any) {
    const failure = recordFailedLoginAttempt(email);
    await recordAuditEvent({
      actorUid: 'anonymous',
      eventType: 'auth.login',
      outcome: failure.locked ? 'blocked' : 'failure',
      ipAddress: ip,
      userAgent: ua,
      details: { email, attempts: failure.attempts, reason: err?.message },
    });
    res.status(err?.statusCode || 401).json({
      error: err?.message || 'Invalid credentials.',
      code: err?.errorCode || 'invalid_credentials',
    });
  }
}

export async function syncFirebaseSession(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }
  const ip = req.ip || '';
  const ua = req.headers['user-agent'] || '';
  const now = new Date().toISOString();

  const updated = await dataStore.upsertUser({
    ...req.authUser,
    lastLoginAt: now,
    updatedAt: now,
  });

  const sessionId = `sess_${crypto.randomBytes(12).toString('hex')}`;
  await dataStore.saveSession({
    sessionId,
    uid: updated.uid,
    clientId: 'central-portal',
    userAgent: ua,
    ipAddress: ip,
    active: true,
    lastSeenAt: now,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: now,
  });

  await recordAuditEvent({
    actorUid: updated.uid,
    eventType: 'auth.session_sync',
    outcome: 'success',
    ipAddress: ip,
    userAgent: ua,
    details: { tokenType: req.authTokenType || 'firebase' },
  });

  res.json({ user: updated, sessionId });
}

export function getGoogleAuthConfig(_req: Request, res: Response): void {
  res.json({
    provider: 'google',
    projectId: firebaseConfig.projectId,
    authDomain: firebaseConfig.authDomain,
    oAuthClientId: firebaseConfig.oAuthClientId || null,
    flow: 'firebase_popup_or_oidc_redirect',
  });
}

export async function logoutUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Unauthorized', code: 'unauthorized' });
    return;
  }

  const { sessionId } = (req.body || {}) as { sessionId?: string };
  if (sessionId) {
    await dataStore.revokeSession(sessionId, req.authUser.uid);
  } else {
    await dataStore.revokeAllSessionsForUser(req.authUser.uid);
    await dataStore.revokeRefreshTokensForUser(req.authUser.uid);
  }

  await recordAuditEvent({
    actorUid: req.authUser.uid,
    eventType: 'auth.logout',
    outcome: 'success',
    ipAddress: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
    details: { scope: sessionId ? 'single_session' : 'all_sessions' },
  });

  res.json({ ok: true, message: 'Signed out and active tokens revoked.' });
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const { email } = req.body as { email: string };
  try {
    await firebaseRestSendPasswordReset(email);
  } catch {
    // Always return generic success to avoid email enumeration
  }
  await recordAuditEvent({
    actorUid: 'anonymous',
    eventType: 'auth.forgot_password',
    outcome: 'success',
    ipAddress: req.ip || '',
    details: { email },
  });
  res.json({
    ok: true,
    message: 'If an account exists for that email, a password reset link has been sent.',
  });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  const { oobCode, newPassword } = req.body as { oobCode: string; newPassword: string };
  try {
    const result = await firebaseRestConfirmPasswordReset(oobCode, newPassword);
    await recordAuditEvent({
      actorUid: 'anonymous',
      eventType: 'auth.reset_password',
      outcome: 'success',
      ipAddress: req.ip || '',
      details: { email: result.email },
    });
    res.json({ ok: true, email: result.email, message: 'Password has been reset successfully.' });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Unable to reset password.',
      code: err?.errorCode || 'reset_failed',
    });
  }
}

export async function verifyEmail(req: Request, res: Response): Promise<void> {
  const { idToken, oobCode } = req.body as { idToken?: string; oobCode?: string };
  try {
    if (oobCode) {
      const result = await firebaseRestVerifyEmailOob(oobCode);
      res.json({ ok: true, email: result.email, verified: true });
      return;
    }
    if (idToken) {
      await firebaseRestSendEmailVerification(idToken);
      res.json({ ok: true, message: 'Verification email dispatched.' });
      return;
    }
    res.status(400).json({ error: 'Provide either idToken or oobCode.', code: 'validation_error' });
  } catch (err: any) {
    res.status(err?.statusCode || 400).json({
      error: err?.message || 'Email verification failed.',
      code: err?.errorCode || 'verification_failed',
    });
  }
}
