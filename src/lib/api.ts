import { auth } from './firebase.ts';
import type {
  AuditLogRecord,
  DeveloperApiKey,
  DeveloperApplication,
  OAuthClientMetadata,
  SessionRecord,
  UsageAnalytics,
  UserProfile,
} from '../types/platform.ts';

async function getBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & { requireAuthToken?: boolean } = {}
): Promise<T> {
  const { requireAuthToken = true, headers: extraHeaders, ...rest } = options;
  const baseHeaders = requireAuthToken
    ? await getBearerHeaders()
    : { 'Content-Type': 'application/json' };

  const res = await fetch(path, {
    ...rest,
    headers: {
      ...baseHeaders,
      ...(extraHeaders || {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export const platformApi = {
  getHealth: () =>
    apiRequest<{ status: string; storageMode: 'mongodb' | 'memory'; timestamp: string }>(
      '/api/v1/health',
      { requireAuthToken: false }
    ),

  syncSession: () =>
    apiRequest<{ user: UserProfile; sessionId: string }>('/api/v1/auth/session', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  logout: (sessionId?: string) =>
    apiRequest<{ ok: boolean }>('/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    }),

  getProfile: () => apiRequest<{ user: UserProfile }>('/api/v1/users/me'),

  updateProfile: (payload: {
    displayName?: string;
    role?: 'user' | 'developer';
    preferences?: Partial<UserProfile['preferences']>;
  }) =>
    apiRequest<{ user: UserProfile }>('/api/v1/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listSessions: () => apiRequest<{ sessions: SessionRecord[] }>('/api/v1/users/me/sessions'),

  revokeSession: (sessionId: string) =>
    apiRequest<{ ok: boolean }>(`/api/v1/users/me/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),

  listApplications: () =>
    apiRequest<{ applications: DeveloperApplication[] }>('/api/v1/applications'),

  createApplication: (payload: {
    name: string;
    description?: string;
    websiteUrl?: string;
    redirectUris?: string[];
    allowAnyRedirectUri?: boolean;
    authProviders?: { emailPassword: boolean; google: boolean };
  }) =>
    apiRequest<{ application: DeveloperApplication; clientSecret: string }>('/api/v1/applications', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateApplication: (
    appId: string,
    payload: {
      name?: string;
      description?: string;
      websiteUrl?: string;
      redirectUris?: string[];
      allowAnyRedirectUri?: boolean;
      corsOrigins?: string[];
    }
  ) =>
    apiRequest<{ application: DeveloperApplication }>(
      `/api/v1/applications/${encodeURIComponent(appId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  rotateApplicationSecret: (appId: string) =>
    apiRequest<{ application: DeveloperApplication; clientSecret: string }>(
      `/api/v1/applications/${encodeURIComponent(appId)}/rotate-secret`,
      { method: 'POST', body: JSON.stringify({}) }
    ),

  revokeApplication: (appId: string) =>
    apiRequest<{ application: DeveloperApplication }>(
      `/api/v1/applications/${encodeURIComponent(appId)}`,
      { method: 'DELETE' }
    ),

  activateApplication: (appId: string) =>
    apiRequest<{ application: DeveloperApplication }>(
      `/api/v1/applications/${encodeURIComponent(appId)}/activate`,
      { method: 'POST', body: JSON.stringify({}) }
    ),

  listApiKeys: () => apiRequest<{ apiKeys: DeveloperApiKey[] }>('/api/v1/api-keys'),

  createApiKey: (payload: { appId: string; name: string; scopes?: string[] }) =>
    apiRequest<{ apiKey: DeveloperApiKey; plaintextKey: string }>('/api/v1/api-keys', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  revokeApiKey: (keyId: string) =>
    apiRequest<{ apiKey: DeveloperApiKey }>(`/api/v1/api-keys/${encodeURIComponent(keyId)}`, {
      method: 'DELETE',
    }),

  activateApiKey: (keyId: string) =>
    apiRequest<{ apiKey: DeveloperApiKey }>(
      `/api/v1/api-keys/${encodeURIComponent(keyId)}/activate`,
      { method: 'POST', body: JSON.stringify({}) }
    ),

  getUsageAnalytics: () => apiRequest<UsageAnalytics>('/api/v1/analytics/usage'),

  getAuditLogs: (limit = 50) =>
    apiRequest<{ logs: AuditLogRecord[] }>(`/api/v1/audit-logs?limit=${limit}`),

  getOAuthClient: (clientId: string) =>
    apiRequest<OAuthClientMetadata>(`/api/v1/oauth/client/${encodeURIComponent(clientId)}`, {
      requireAuthToken: false,
    }),

  authorizeOAuth: (payload: {
    client_id: string;
    redirect_uri: string;
    response_type: 'code';
    scope?: string;
    state?: string;
    nonce?: string;
    code_challenge?: string;
    code_challenge_method?: 'S256' | 'plain' | '';
  }) =>
    apiRequest<{ code: string; state: string; redirectUrl: string }>('/api/v1/oauth/authorize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  exchangeOAuthToken: (payload: Record<string, string>) =>
    apiRequest<{
      token_type: string;
      expires_in: number;
      access_token: string;
      id_token: string;
      refresh_token: string;
      scope: string;
    }>('/api/v1/oauth/token', {
      method: 'POST',
      requireAuthToken: false,
      body: JSON.stringify(payload),
    }),

  fetchUserInfoWithAccessToken: (accessToken: string) =>
    apiRequest<Record<string, unknown>>('/api/v1/oauth/userinfo', {
      requireAuthToken: false,
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }),

  revokeOAuthToken: (token: string) =>
    apiRequest<{ ok: boolean; revoked: boolean }>('/api/v1/oauth/revoke', {
      method: 'POST',
      requireAuthToken: false,
      body: JSON.stringify({ token }),
    }),

  getOpenApiSpec: () =>
    apiRequest<Record<string, any>>('/api/v1/openapi.json', { requireAuthToken: false }),
};
