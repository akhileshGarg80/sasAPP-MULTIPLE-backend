import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { firebaseConfig } from '../config/env.ts';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

const adminAuth = getAuth(adminApp);

const IDENTITY_TOOLKIT_BASE = 'https://identitytoolkit.googleapis.com/v1';

export interface FirebaseIdentityResponse {
  idToken: string;
  refreshToken: string;
  expiresIn: string;
  localId: string;
  email: string;
  displayName?: string;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  return adminAuth.verifyIdToken(idToken);
}

export async function firebaseRestSignUp(
  email: string,
  password: string,
  displayName?: string
): Promise<FirebaseIdentityResponse> {
  const res = await fetch(
    `${IDENTITY_TOOLKIT_BASE}/accounts:signUp?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
    }
  );
  const data = (await res.json()) as any;
  if (!res.ok) {
    throw formatFirebaseRestError(data?.error?.message || 'REGISTRATION_FAILED');
  }

  if (displayName && data.idToken) {
    await fetch(
      `${IDENTITY_TOOLKIT_BASE}/accounts:update?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: data.idToken,
          displayName,
          returnSecureToken: false,
        }),
      }
    );
  }

  return {
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    expiresIn: data.expiresIn,
    localId: data.localId,
    email: data.email,
    displayName: displayName || data.displayName,
  };
}

export async function firebaseRestSignIn(
  email: string,
  password: string
): Promise<FirebaseIdentityResponse> {
  const res = await fetch(
    `${IDENTITY_TOOLKIT_BASE}/accounts:signInWithPassword?key=${encodeURIComponent(
      firebaseConfig.apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        returnSecureToken: true,
      }),
    }
  );
  const data = (await res.json()) as any;
  if (!res.ok) {
    throw formatFirebaseRestError(data?.error?.message || 'LOGIN_FAILED');
  }
  return {
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    expiresIn: data.expiresIn,
    localId: data.localId,
    email: data.email,
    displayName: data.displayName,
  };
}

export async function firebaseRestSendPasswordReset(email: string): Promise<void> {
  const res = await fetch(
    `${IDENTITY_TOOLKIT_BASE}/accounts:sendOobCode?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestType: 'PASSWORD_RESET',
        email,
      }),
    }
  );
  const data = (await res.json()) as any;
  if (!res.ok) {
    throw formatFirebaseRestError(data?.error?.message || 'PASSWORD_RESET_FAILED');
  }
}

export async function firebaseRestConfirmPasswordReset(
  oobCode: string,
  newPassword: string
): Promise<{ email: string }> {
  const res = await fetch(
    `${IDENTITY_TOOLKIT_BASE}/accounts:resetPassword?key=${encodeURIComponent(
      firebaseConfig.apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        oobCode,
        newPassword,
      }),
    }
  );
  const data = (await res.json()) as any;
  if (!res.ok) {
    throw formatFirebaseRestError(data?.error?.message || 'CONFIRM_RESET_FAILED');
  }
  return { email: data.email || '' };
}

export async function firebaseRestSendEmailVerification(idToken: string): Promise<void> {
  const res = await fetch(
    `${IDENTITY_TOOLKIT_BASE}/accounts:sendOobCode?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestType: 'VERIFY_EMAIL',
        idToken,
      }),
    }
  );
  const data = (await res.json()) as any;
  if (!res.ok) {
    throw formatFirebaseRestError(data?.error?.message || 'VERIFICATION_EMAIL_FAILED');
  }
}

export async function firebaseRestVerifyEmailOob(oobCode: string): Promise<{ email: string }> {
  const res = await fetch(
    `${IDENTITY_TOOLKIT_BASE}/accounts:update?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oobCode }),
    }
  );
  const data = (await res.json()) as any;
  if (!res.ok) {
    throw formatFirebaseRestError(data?.error?.message || 'EMAIL_VERIFICATION_FAILED');
  }
  return { email: data.email || '' };
}

function formatFirebaseRestError(code: string): Error & { statusCode?: number; errorCode?: string } {
  const err = new Error(code) as Error & { statusCode?: number; errorCode?: string };
  if (code.includes('OPERATION_NOT_ALLOWED')) {
    err.message =
      'Email/Password sign-in provider is not enabled yet in Firebase Console (Authentication -> Sign-in method).';
    err.statusCode = 400;
    err.errorCode = 'auth/operation-not-allowed';
  } else if (code.includes('EMAIL_EXISTS')) {
    err.message = 'An account with this email already exists.';
    err.statusCode = 409;
    err.errorCode = 'auth/email-already-in-use';
  } else if (
    code.includes('INVALID_LOGIN_CREDENTIALS') ||
    code.includes('INVALID_PASSWORD') ||
    code.includes('EMAIL_NOT_FOUND')
  ) {
    err.message = 'Invalid email or password.';
    err.statusCode = 401;
    err.errorCode = 'auth/invalid-credential';
  } else if (code.includes('TOO_MANY_ATTEMPTS_TRY_LATER')) {
    err.message = 'Too many failed attempts. Please try again later.';
    err.statusCode = 429;
    err.errorCode = 'auth/too-many-requests';
  } else {
    err.statusCode = 400;
    err.errorCode = `auth/${code.toLowerCase()}`;
  }
  return err;
}
