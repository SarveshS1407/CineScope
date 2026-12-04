import type {
  AuthUser,
  EmailDeliveryInfo,
  GuestConflictSummary,
  GuestMergeStrategy,
  GuestStatePayload,
  UserSessionInfo,
} from '../domain/authTypes';
import { resolveApiUrl } from './apiClient';

/**
 * In-memory session token backup for environments where third-party iframe cookies
 * may be restricted. Never written to localStorage or sessionStorage.
 */
let inMemoryBearerToken: string | null = null;

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryBearerToken = token;
}

export class AuthApiError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function authFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'CineScope');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryBearerToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryBearerToken}`);
  }

  const res = await fetch(resolveApiUrl(url), {
    ...init,
    credentials: 'include',
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new AuthApiError(
      String(data.error || data.message || `Request failed (${res.status})`),
      res.status,
      typeof data.code === 'string' ? data.code : undefined,
      typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
    );
  }
  return data as T;
}

export async function fetchCurrentSession(): Promise<{
  authenticated: boolean;
  user: AuthUser | null;
  sessionId?: string;
  sessionExpired?: boolean;
  googleOAuthConfigured: boolean;
}> {
  return authFetch('/api/auth/me', { method: 'GET' });
}

export async function signupAccount(payload: {
  displayName: string;
  email: string;
  password: string;
  rememberMe: boolean;
  preferredCity?: AuthUser['preferredCity'];
  theme?: 'dark' | 'light';
  guestData?: GuestStatePayload;
}): Promise<{
  user: AuthUser;
  sessionId: string;
  sessionToken?: string;
  verificationDelivery: EmailDeliveryInfo;
}> {
  const res = await authFetch<{
    user: AuthUser;
    sessionId: string;
    sessionToken?: string;
    verificationDelivery: EmailDeliveryInfo;
  }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.sessionToken) setInMemoryAuthToken(res.sessionToken);
  return res;
}

export async function loginAccount(payload: {
  email: string;
  password: string;
  rememberMe: boolean;
  guestData?: GuestStatePayload;
}): Promise<{
  user: AuthUser;
  sessionId: string;
  sessionToken?: string;
  guestMigration?: { applied: boolean; conflicts: GuestConflictSummary } | null;
}> {
  const res = await authFetch<{
    user: AuthUser;
    sessionId: string;
    sessionToken?: string;
    guestMigration?: { applied: boolean; conflicts: GuestConflictSummary } | null;
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.sessionToken) setInMemoryAuthToken(res.sessionToken);
  return res;
}

export async function logoutAccount(): Promise<void> {
  try {
    await authFetch('/api/auth/logout', { method: 'POST' });
  } finally {
    setInMemoryAuthToken(null);
  }
}

export async function logoutAllSessions(): Promise<{ revokedCount: number }> {
  try {
    return await authFetch('/api/auth/logout-all', { method: 'POST' });
  } finally {
    setInMemoryAuthToken(null);
  }
}

export async function listActiveSessions(): Promise<{ sessions: UserSessionInfo[] }> {
  return authFetch('/api/auth/sessions', { method: 'GET' });
}

export async function revokeActiveSession(
  sessionId: string,
): Promise<{ ok: boolean; signedOutCurrent: boolean; sessions: UserSessionInfo[] }> {
  const res = await authFetch<{
    ok: boolean;
    signedOutCurrent: boolean;
    sessions: UserSessionInfo[];
  }>(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
  if (res.signedOutCurrent) setInMemoryAuthToken(null);
  return res;
}

export async function verifyEmailWithToken(token: string): Promise<{
  status: 'verified' | 'already_verified' | 'expired' | 'invalid';
  user?: AuthUser;
  message: string;
}> {
  const res = await fetch(resolveApiUrl('/api/auth/verify-email'), {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'CineScope',
      ...(inMemoryBearerToken ? { Authorization: `Bearer ${inMemoryBearerToken}` } : {}),
    },
    body: JSON.stringify({ token }),
  });
  return (await res.json()) as {
    status: 'verified' | 'already_verified' | 'expired' | 'invalid';
    user?: AuthUser;
    message: string;
  };
}

export async function resendVerificationEmail(): Promise<{
  ok: boolean;
  message: string;
  verificationDelivery: EmailDeliveryInfo;
}> {
  return authFetch('/api/auth/resend-verification', { method: 'POST' });
}

export async function updateUnverifiedSignupEmail(newEmail: string): Promise<{
  user: AuthUser;
  verificationDelivery: EmailDeliveryInfo;
}> {
  return authFetch('/api/auth/update-signup-email', {
    method: 'POST',
    body: JSON.stringify({ newEmail }),
  });
}

export async function requestPasswordReset(email: string): Promise<{
  ok: boolean;
  message: string;
  resetDelivery?: EmailDeliveryInfo;
}> {
  return authFetch('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function validateResetToken(token: string): Promise<{
  valid: boolean;
  status: 'valid' | 'expired' | 'used' | 'invalid';
  maskedEmail?: string;
  message: string;
}> {
  const res = await fetch(
    resolveApiUrl(`/api/auth/reset-password/validate?token=${encodeURIComponent(token)}`),
    {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'CineScope' },
    },
  );
  return (await res.json()) as {
    valid: boolean;
    status: 'valid' | 'expired' | 'used' | 'invalid';
    maskedEmail?: string;
    message: string;
  };
}

export async function confirmPasswordReset(payload: {
  token: string;
  newPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  const res = await authFetch<{ ok: boolean; message: string }>('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setInMemoryAuthToken(null);
  return res;
}

export async function patchUserProfile(
  updates: Partial<AuthUser>,
): Promise<{ user: AuthUser }> {
  return authFetch('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function resolveGuestMigration(payload: {
  guestData: GuestStatePayload;
  strategy: GuestMergeStrategy;
}): Promise<{ ok: boolean; applied: boolean; conflicts: GuestConflictSummary; user: AuthUser }> {
  return authFetch('/api/auth/migrate-guest', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function changeAccountPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: boolean; revokedOtherSessions: number; message: string }> {
  return authFetch('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function requestAccountEmailChange(payload: {
  currentPassword: string;
  newEmail: string;
}): Promise<{ ok: boolean; user: AuthUser; delivery: EmailDeliveryInfo; message: string }> {
  return authFetch('/api/auth/change-email', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function confirmAccountEmailChange(token: string): Promise<{
  status: 'confirmed' | 'expired' | 'invalid' | 'conflict';
  user?: AuthUser;
  message: string;
}> {
  const res = await fetch(resolveApiUrl('/api/auth/confirm-email-change'), {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'CineScope',
      ...(inMemoryBearerToken ? { Authorization: `Bearer ${inMemoryBearerToken}` } : {}),
    },
    body: JSON.stringify({ token }),
  });
  return (await res.json()) as {
    status: 'confirmed' | 'expired' | 'invalid' | 'conflict';
    user?: AuthUser;
    message: string;
  };
}

export async function deleteAccountPermanently(payload: {
  currentPassword: string;
  confirmPhrase: string;
}): Promise<{ ok: boolean; message: string }> {
  const res = await authFetch<{ ok: boolean; message: string }>('/api/auth/account', {
    method: 'DELETE',
    body: JSON.stringify(payload),
  });
  setInMemoryAuthToken(null);
  return res;
}
