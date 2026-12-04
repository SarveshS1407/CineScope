import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { CityName } from '../../domain/types';
import {
  CURATED_AVATAR_PRESETS,
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEFAULT_PRIVACY_SETTINGS,
  type AuthUser,
  type GuestMergeStrategy,
  type GuestStatePayload,
  type NotificationPreferences,
  type PrivacySettings,
  type UserSessionInfo,
} from '../../domain/authTypes';
import type { DistrictMovie } from '../districtMcp/types';
import {
  deriveDefaultUsername,
  detectGuestMigrationConflicts,
  evaluatePasswordStrength,
  isValidEmail,
  mergeGuestDataIntoUser,
  normalizeEmail,
  validateAvatarDataUrl,
  validateUsername,
} from '../../utils/passwordPolicy';

export type AuthTokenKind = 'email_verify' | 'password_reset' | 'email_change';

interface StoredUserRecord extends AuthUser {
  passwordHash: string;
}

interface StoredSessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  deviceLabel: string;
  userAgentSummary: string;
  ipHash: string;
  rememberMe: boolean;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

interface StoredTokenRecord {
  id: string;
  userId: string;
  kind: AuthTokenKind;
  tokenHash: string;
  targetEmail: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
}

interface AuthStoreData {
  version: 1;
  users: StoredUserRecord[];
  sessions: StoredSessionRecord[];
  tokens: StoredTokenRecord[];
}

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };
const SESSION_SHORT_MS = 24 * 60 * 60 * 1000; // 24 hours
const SESSION_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes
const EMAIL_CHANGE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexKey] = parts;
  if (!salt || !hexKey) return false;
  const expected = Buffer.from(hexKey, 'hex');
  if (expected.length !== SCRYPT_KEYLEN) return false;

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function summarizeUserAgent(uaRaw: string | undefined): {
  deviceLabel: string;
  userAgentSummary: string;
} {
  const ua = (uaRaw || '').trim();
  if (!ua) {
    return { deviceLabel: 'Web Browser', userAgentSummary: 'Unknown browser' };
  }
  const os = /iPhone|iPad/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
      ? 'Android'
      : /Mac OS X|Macintosh/i.test(ua)
        ? 'macOS'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Desktop';

  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua) && !/Chromium/i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua) && !/Chrome/i.test(ua)
          ? 'Safari'
          : 'Browser';

  return {
    deviceLabel: `${browser} on ${os}`,
    userAgentSummary: `${browser} · ${os}`,
  };
}

function stripSensitiveUser(record: StoredUserRecord): AuthUser {
  const { passwordHash: _passwordHash, ...publicUser } = record;
  return {
    ...publicUser,
    notifications: { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(publicUser.notifications || {}) },
    privacy: { ...DEFAULT_PRIVACY_SETTINGS, ...(publicUser.privacy || {}) },
    favouriteGenres: Array.isArray(publicUser.favouriteGenres) ? publicUser.favouriteGenres : [],
    favouriteArtists: Array.isArray(publicUser.favouriteArtists) ? publicUser.favouriteArtists : [],
    favouriteCinemaChains: Array.isArray(publicUser.favouriteCinemaChains)
      ? publicUser.favouriteCinemaChains
      : [],
    favouriteFormats: Array.isArray(publicUser.favouriteFormats) ? publicUser.favouriteFormats : [],
    preferredLanguages: Array.isArray(publicUser.preferredLanguages)
      ? publicUser.preferredLanguages
      : ['Tamil', 'English'],
    watchlist: Array.isArray(publicUser.watchlist) ? publicUser.watchlist : [],
    recentlyViewed: Array.isArray(publicUser.recentlyViewed) ? publicUser.recentlyViewed : [],
    moodHistory: Array.isArray(publicUser.moodHistory) ? publicUser.moodHistory : [],
  };
}

export class AuthStore {
  private readonly filePath: string;
  private state: AuthStoreData;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.state = this.load();
  }

  private load(): AuthStoreData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as AuthStoreData;
        if (
          parsed &&
          Array.isArray(parsed.users) &&
          Array.isArray(parsed.sessions) &&
          Array.isArray(parsed.tokens)
        ) {
          return parsed;
        }
      }
    } catch {
      // fall back to fresh empty store
    }
    const fresh: AuthStoreData = { version: 1, users: [], sessions: [], tokens: [] };
    this.persist(fresh);
    return fresh;
  }

  private persist(data: AuthStoreData = this.state): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
  }

  private purgeExpired(nowMs: number = Date.now()): void {
    const beforeSessions = this.state.sessions.length;
    const beforeTokens = this.state.tokens.length;
    this.state.sessions = this.state.sessions.filter(
      (s) => new Date(s.expiresAt).getTime() > nowMs,
    );
    // Keep used/expired tokens briefly (24h) only so users clicking an old link get a clear "already used/expired" state
    const retentionCutoff = nowMs - 24 * 60 * 60 * 1000;
    this.state.tokens = this.state.tokens.filter(
      (t) => new Date(t.expiresAt).getTime() > retentionCutoff,
    );
    if (
      this.state.sessions.length !== beforeSessions ||
      this.state.tokens.length !== beforeTokens
    ) {
      this.persist();
    }
  }

  private allocateUniqueUsername(displayName: string, email: string, excludeUserId?: string): string {
    const base = deriveDefaultUsername(displayName, email);
    const taken = new Set(
      this.state.users
        .filter((u) => u.id !== excludeUserId)
        .map((u) => u.username.toLowerCase()),
    );
    if (!taken.has(base)) return base;
    for (let i = 2; i < 9999; i++) {
      const candidate = `${base.slice(0, 19)}${i}`;
      if (!taken.has(candidate)) return candidate;
    }
    return `${base.slice(0, 15)}_${crypto.randomBytes(3).toString('hex')}`;
  }

  async createUser(input: {
    displayName: string;
    email: string;
    password: string;
    preferredCity?: CityName;
    theme?: 'dark' | 'light';
    guestData?: GuestStatePayload;
  }): Promise<
    | { ok: true; user: AuthUser; verificationToken: string; verificationExpiresAt: string }
    | { ok: false; code: 'INVALID_EMAIL' | 'EMAIL_EXISTS' | 'WEAK_PASSWORD' | 'INVALID_NAME'; error: string }
  > {
    const displayName = input.displayName.trim().slice(0, 64);
    if (displayName.length < 2) {
      return { ok: false, code: 'INVALID_NAME', error: 'Please enter your name (at least 2 characters).' };
    }
    const email = normalizeEmail(input.email);
    if (!isValidEmail(email)) {
      return { ok: false, code: 'INVALID_EMAIL', error: 'Please enter a valid email address.' };
    }
    const strength = evaluatePasswordStrength(input.password, { email, displayName });
    if (!strength.isAcceptable) {
      return {
        ok: false,
        code: 'WEAK_PASSWORD',
        error: `Password is too weak (${strength.label}). ${strength.guidance.slice(0, 2).join('. ')}.`,
      };
    }

    const existing = this.state.users.find(
      (u) => u.email === email || u.pendingEmail === email,
    );
    if (existing) {
      return {
        ok: false,
        code: 'EMAIL_EXISTS',
        error: 'An account with this email already exists. Try signing in or resetting your password.',
      };
    }

    const nowIso = new Date().toISOString();
    const passwordHash = await hashPassword(input.password);
    const id = `usr_${crypto.randomUUID()}`;
    const username = this.allocateUniqueUsername(displayName, email);
    const presetIdx = crypto.randomBytes(1)[0] % CURATED_AVATAR_PRESETS.length;
    const preset = CURATED_AVATAR_PRESETS[presetIdx];

    const record: StoredUserRecord = {
      id,
      email,
      emailVerified: false,
      pendingEmail: null,
      passwordHash,
      displayName,
      username,
      avatarPreset: preset.id,
      avatarDataUrl: null,
      bio: '',
      favouriteMovie: '',
      favouriteGenres: [],
      favouriteArtists: [],
      favouriteCinemaChains: [],
      favouriteFormats: [],
      preferredCity: input.guestData?.preferredCity ?? input.preferredCity ?? 'Chennai',
      preferredLanguages: ['Tamil', 'English'],
      theme: input.guestData?.theme ?? input.theme ?? 'dark',
      profileAccent: preset.accent,
      notifications: { ...DEFAULT_NOTIFICATION_PREFERENCES },
      privacy: { ...DEFAULT_PRIVACY_SETTINGS },
      watchlist: Array.isArray(input.guestData?.watchlist)
        ? input.guestData!.watchlist.slice(0, 100)
        : [],
      recentlyViewed: Array.isArray(input.guestData?.recentlyViewed)
        ? input.guestData!.recentlyViewed.slice(0, 24)
        : [],
      moodHistory: Array.isArray(input.guestData?.moodHistory)
        ? Array.from(new Set(input.guestData!.moodHistory)).slice(0, 20)
        : [],
      profileCompleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.users.push(record);
    const { rawToken, expiresAt } = this.createTokenInternal(id, 'email_verify', email, EMAIL_VERIFY_TTL_MS);
    this.persist();

    return {
      ok: true,
      user: stripSensitiveUser(record),
      verificationToken: rawToken,
      verificationExpiresAt: expiresAt,
    };
  }

  async authenticateUser(input: {
    email: string;
    password: string;
  }): Promise<
    | { ok: true; user: AuthUser }
    | { ok: false; error: string }
  > {
    const email = normalizeEmail(input.email);
    const user = this.state.users.find((u) => u.email === email);
    if (!user) {
      // Equalize timing slightly by running a dummy scrypt check against a fixed invalid hash
      await hashPassword('cinescope_dummy_timing_pad_!9');
      return { ok: false, error: 'Invalid email or password.' };
    }
    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      return { ok: false, error: 'Invalid email or password.' };
    }
    return { ok: true, user: stripSensitiveUser(user) };
  }

  createSession(input: {
    userId: string;
    rememberMe: boolean;
    userAgent?: string;
    ipAddress?: string;
  }): { rawToken: string; session: StoredSessionRecord } {
    this.purgeExpired();
    const rawToken = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const nowMs = Date.now();
    const ttlMs = input.rememberMe ? SESSION_REMEMBER_MS : SESSION_SHORT_MS;
    const { deviceLabel, userAgentSummary } = summarizeUserAgent(input.userAgent);
    const ipHash = input.ipAddress
      ? crypto.createHash('sha256').update(input.ipAddress).digest('hex').slice(0, 16)
      : 'unknown';

    const session: StoredSessionRecord = {
      id: `ses_${crypto.randomUUID()}`,
      userId: input.userId,
      tokenHash,
      deviceLabel,
      userAgentSummary,
      ipHash,
      rememberMe: input.rememberMe,
      createdAt: new Date(nowMs).toISOString(),
      lastActiveAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + ttlMs).toISOString(),
    };
    this.state.sessions.push(session);
    this.persist();
    return { rawToken, session };
  }

  resolveSession(rawToken: string | null | undefined): {
    user: AuthUser;
    session: StoredSessionRecord;
  } | null {
    if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 16) return null;
    const nowMs = Date.now();
    this.purgeExpired(nowMs);
    const tokenHash = hashOpaqueToken(rawToken);
    const session = this.state.sessions.find((s) => s.tokenHash === tokenHash);
    if (!session) return null;
    if (new Date(session.expiresAt).getTime() <= nowMs) return null;

    const user = this.state.users.find((u) => u.id === session.userId);
    if (!user) return null;

    // Update lastActiveAt at most once per minute to avoid excessive disk writes
    if (nowMs - new Date(session.lastActiveAt).getTime() > 60_000) {
      session.lastActiveAt = new Date(nowMs).toISOString();
      this.persist();
    }

    return { user: stripSensitiveUser(user), session };
  }

  listSessionsForUser(userId: string, currentSessionId: string): UserSessionInfo[] {
    this.purgeExpired();
    return this.state.sessions
      .filter((s) => s.userId === userId)
      .sort((a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime())
      .map((s) => ({
        id: s.id,
        deviceLabel: s.deviceLabel,
        userAgentSummary: s.userAgentSummary,
        createdAt: s.createdAt,
        lastActiveAt: s.lastActiveAt,
        expiresAt: s.expiresAt,
        rememberMe: s.rememberMe,
        isCurrent: s.id === currentSessionId,
      }));
  }

  revokeSession(userId: string, sessionId: string): boolean {
    const before = this.state.sessions.length;
    this.state.sessions = this.state.sessions.filter(
      (s) => !(s.userId === userId && s.id === sessionId),
    );
    if (this.state.sessions.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  revokeAllSessionsForUser(userId: string, exceptSessionId?: string): number {
    const before = this.state.sessions.length;
    this.state.sessions = this.state.sessions.filter(
      (s) => s.userId !== userId || (exceptSessionId !== undefined && s.id === exceptSessionId),
    );
    const removed = before - this.state.sessions.length;
    if (removed > 0) this.persist();
    return removed;
  }

  private createTokenInternal(
    userId: string,
    kind: AuthTokenKind,
    targetEmail: string,
    ttlMs: number,
  ): { rawToken: string; expiresAt: string } {
    // Invalidate previous unused tokens of the same kind for this user
    const nowIso = new Date().toISOString();
    for (const t of this.state.tokens) {
      if (t.userId === userId && t.kind === kind && !t.usedAt) {
        t.usedAt = nowIso;
      }
    }
    const rawToken = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    this.state.tokens.push({
      id: `tok_${crypto.randomUUID()}`,
      userId,
      kind,
      tokenHash: hashOpaqueToken(rawToken),
      targetEmail,
      createdAt: nowIso,
      expiresAt,
      usedAt: null,
    });
    return { rawToken, expiresAt };
  }

  createResendVerificationToken(
    userId: string,
  ):
    | { ok: true; email: string; displayName: string; rawToken: string; expiresAt: string }
    | { ok: false; code: 'NOT_FOUND' | 'ALREADY_VERIFIED' | 'COOLDOWN'; retryAfterSeconds?: number; error: string } {
    const user = this.state.users.find((u) => u.id === userId);
    if (!user) return { ok: false, code: 'NOT_FOUND', error: 'Account not found.' };
    if (user.emailVerified) {
      return { ok: false, code: 'ALREADY_VERIFIED', error: 'Your email address is already verified.' };
    }

    const nowMs = Date.now();
    const recent = this.state.tokens
      .filter((t) => t.userId === userId && t.kind === 'email_verify')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

    if (recent) {
      const elapsed = nowMs - new Date(recent.createdAt).getTime();
      if (elapsed < RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        return {
          ok: false,
          code: 'COOLDOWN',
          retryAfterSeconds,
          error: `Please wait ${retryAfterSeconds}s before requesting another verification email.`,
        };
      }
    }

    const { rawToken, expiresAt } = this.createTokenInternal(
      user.id,
      'email_verify',
      user.email,
      EMAIL_VERIFY_TTL_MS,
    );
    this.persist();
    return { ok: true, email: user.email, displayName: user.displayName, rawToken, expiresAt };
  }

  verifyEmailToken(rawToken: string): {
    status: 'verified' | 'already_verified' | 'expired' | 'invalid';
    user?: AuthUser;
    message: string;
  } {
    if (!rawToken || rawToken.length < 16) {
      return { status: 'invalid', message: 'This verification link is invalid.' };
    }
    const tokenHash = hashOpaqueToken(rawToken);
    const token = this.state.tokens.find(
      (t) => t.tokenHash === tokenHash && t.kind === 'email_verify',
    );
    if (!token) {
      return { status: 'invalid', message: 'This verification link is invalid or no longer exists.' };
    }
    const user = this.state.users.find((u) => u.id === token.userId);
    if (!user) {
      return { status: 'invalid', message: 'The account associated with this link no longer exists.' };
    }
    if (user.emailVerified) {
      return {
        status: 'already_verified',
        user: stripSensitiveUser(user),
        message: 'Your email address is already verified.',
      };
    }
    if (token.usedAt) {
      return {
        status: 'invalid',
        message: 'This verification link has already been used. Request a fresh link if needed.',
      };
    }
    if (new Date(token.expiresAt).getTime() <= Date.now()) {
      return {
        status: 'expired',
        message: 'This verification link has expired. Request a new verification email.',
      };
    }

    token.usedAt = new Date().toISOString();
    user.emailVerified = true;
    user.updatedAt = new Date().toISOString();
    this.persist();

    return {
      status: 'verified',
      user: stripSensitiveUser(user),
      message: 'Your email address has been verified.',
    };
  }

  createPasswordResetTokenByEmail(rawEmail: string): {
    found: boolean;
    email?: string;
    displayName?: string;
    rawToken?: string;
    expiresAt?: string;
  } {
    const email = normalizeEmail(rawEmail);
    const user = this.state.users.find((u) => u.email === email);
    if (!user) {
      return { found: false };
    }
    const { rawToken, expiresAt } = this.createTokenInternal(
      user.id,
      'password_reset',
      user.email,
      PASSWORD_RESET_TTL_MS,
    );
    this.persist();
    return {
      found: true,
      email: user.email,
      displayName: user.displayName,
      rawToken,
      expiresAt,
    };
  }

  validatePasswordResetToken(rawToken: string): {
    valid: boolean;
    status: 'valid' | 'expired' | 'used' | 'invalid';
    maskedEmail?: string;
    message: string;
  } {
    if (!rawToken || rawToken.length < 16) {
      return { valid: false, status: 'invalid', message: 'This password reset link is invalid.' };
    }
    const tokenHash = hashOpaqueToken(rawToken);
    const token = this.state.tokens.find(
      (t) => t.tokenHash === tokenHash && t.kind === 'password_reset',
    );
    if (!token) {
      return { valid: false, status: 'invalid', message: 'This password reset link is invalid.' };
    }
    if (token.usedAt) {
      return {
        valid: false,
        status: 'used',
        message: 'This password reset link has already been used.',
      };
    }
    if (new Date(token.expiresAt).getTime() <= Date.now()) {
      return {
        valid: false,
        status: 'expired',
        message: 'This password reset link has expired. Request a new reset link.',
      };
    }
    const user = this.state.users.find((u) => u.id === token.userId);
    if (!user) {
      return { valid: false, status: 'invalid', message: 'Account not found for this reset link.' };
    }
    const [local, domain] = user.email.split('@');
    const maskedEmail = `${local.slice(0, 2)}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
    return { valid: true, status: 'valid', maskedEmail, message: 'Token is valid.' };
  }

  async consumePasswordResetToken(
    rawToken: string,
    newPassword: string,
  ): Promise<
    | { ok: true; message: string }
    | { ok: false; code: 'INVALID' | 'EXPIRED' | 'USED' | 'WEAK_PASSWORD'; error: string }
  > {
    const check = this.validatePasswordResetToken(rawToken);
    if (!check.valid) {
      return {
        ok: false,
        code: check.status === 'expired' ? 'EXPIRED' : check.status === 'used' ? 'USED' : 'INVALID',
        error: check.message,
      };
    }
    const tokenHash = hashOpaqueToken(rawToken);
    const token = this.state.tokens.find(
      (t) => t.tokenHash === tokenHash && t.kind === 'password_reset',
    )!;
    const user = this.state.users.find((u) => u.id === token.userId)!;

    const strength = evaluatePasswordStrength(newPassword, {
      email: user.email,
      displayName: user.displayName,
    });
    if (!strength.isAcceptable) {
      return {
        ok: false,
        code: 'WEAK_PASSWORD',
        error: `Password is too weak (${strength.label}). ${strength.guidance.slice(0, 2).join('. ')}.`,
      };
    }

    user.passwordHash = await hashPassword(newPassword);
    user.updatedAt = new Date().toISOString();
    token.usedAt = new Date().toISOString();
    // Security rule: invalidate all active sessions on password reset
    this.state.sessions = this.state.sessions.filter((s) => s.userId !== user.id);
    this.persist();

    return {
      ok: true,
      message: 'Your password has been updated. All previous sessions were signed out for security.',
    };
  }

  async changePassword(input: {
    userId: string;
    currentPassword: string;
    newPassword: string;
    keepSessionId?: string;
  }): Promise<
    | { ok: true; revokedOtherSessions: number }
    | { ok: false; code: 'NOT_FOUND' | 'INVALID_CURRENT' | 'WEAK_PASSWORD' | 'SAME_PASSWORD'; error: string }
  > {
    const user = this.state.users.find((u) => u.id === input.userId);
    if (!user) return { ok: false, code: 'NOT_FOUND', error: 'Account not found.' };

    const validCurrent = await verifyPassword(input.currentPassword, user.passwordHash);
    if (!validCurrent) {
      return { ok: false, code: 'INVALID_CURRENT', error: 'Current password is incorrect.' };
    }
    if (input.currentPassword === input.newPassword) {
      return {
        ok: false,
        code: 'SAME_PASSWORD',
        error: 'New password must be different from your current password.',
      };
    }
    const strength = evaluatePasswordStrength(input.newPassword, {
      email: user.email,
      displayName: user.displayName,
    });
    if (!strength.isAcceptable) {
      return {
        ok: false,
        code: 'WEAK_PASSWORD',
        error: `New password is too weak (${strength.label}). ${strength.guidance.slice(0, 2).join('. ')}.`,
      };
    }

    user.passwordHash = await hashPassword(input.newPassword);
    user.updatedAt = new Date().toISOString();
    const revokedOtherSessions = this.revokeAllSessionsForUser(user.id, input.keepSessionId);
    this.persist();

    return { ok: true, revokedOtherSessions };
  }

  async requestEmailChange(input: {
    userId: string;
    currentPassword: string;
    newEmail: string;
  }): Promise<
    | { ok: true; user: AuthUser; targetEmail: string; rawToken: string; expiresAt: string }
    | { ok: false; code: 'NOT_FOUND' | 'INVALID_PASSWORD' | 'INVALID_EMAIL' | 'EMAIL_EXISTS' | 'SAME_EMAIL'; error: string }
  > {
    const user = this.state.users.find((u) => u.id === input.userId);
    if (!user) return { ok: false, code: 'NOT_FOUND', error: 'Account not found.' };

    const validPassword = await verifyPassword(input.currentPassword, user.passwordHash);
    if (!validPassword) {
      return { ok: false, code: 'INVALID_PASSWORD', error: 'Current password is incorrect.' };
    }

    const nextEmail = normalizeEmail(input.newEmail);
    if (!isValidEmail(nextEmail)) {
      return { ok: false, code: 'INVALID_EMAIL', error: 'Please enter a valid new email address.' };
    }
    if (nextEmail === user.email) {
      return { ok: false, code: 'SAME_EMAIL', error: 'That is already your current email address.' };
    }

    const conflict = this.state.users.find(
      (u) => u.id !== user.id && (u.email === nextEmail || u.pendingEmail === nextEmail),
    );
    if (conflict) {
      return { ok: false, code: 'EMAIL_EXISTS', error: 'That email address is already registered.' };
    }

    user.pendingEmail = nextEmail;
    user.updatedAt = new Date().toISOString();
    const { rawToken, expiresAt } = this.createTokenInternal(
      user.id,
      'email_change',
      nextEmail,
      EMAIL_CHANGE_TTL_MS,
    );
    this.persist();

    return {
      ok: true,
      user: stripSensitiveUser(user),
      targetEmail: nextEmail,
      rawToken,
      expiresAt,
    };
  }

  confirmEmailChangeToken(rawToken: string): {
    status: 'confirmed' | 'expired' | 'invalid' | 'conflict';
    user?: AuthUser;
    message: string;
  } {
    if (!rawToken || rawToken.length < 16) {
      return { status: 'invalid', message: 'This email-change link is invalid.' };
    }
    const tokenHash = hashOpaqueToken(rawToken);
    const token = this.state.tokens.find(
      (t) => t.tokenHash === tokenHash && t.kind === 'email_change',
    );
    if (!token || token.usedAt) {
      return {
        status: 'invalid',
        message: 'This email-change link is invalid or has already been used.',
      };
    }
    if (new Date(token.expiresAt).getTime() <= Date.now()) {
      return {
        status: 'expired',
        message: 'This email-change link has expired. Please request a new email change.',
      };
    }
    const user = this.state.users.find((u) => u.id === token.userId);
    if (!user) {
      return { status: 'invalid', message: 'Account not found.' };
    }
    const conflict = this.state.users.find(
      (u) => u.id !== user.id && u.email === token.targetEmail,
    );
    if (conflict) {
      return {
        status: 'conflict',
        message: 'That email address is already registered to another account.',
      };
    }

    user.email = token.targetEmail;
    user.pendingEmail = null;
    user.emailVerified = true;
    user.updatedAt = new Date().toISOString();
    token.usedAt = new Date().toISOString();
    this.persist();

    return {
      status: 'confirmed',
      user: stripSensitiveUser(user),
      message: `Your email address has been updated to ${user.email} and verified.`,
    };
  }

  updateUnverifiedSignupEmail(input: {
    userId: string;
    newEmail: string;
  }):
    | { ok: true; user: AuthUser; rawToken: string; expiresAt: string }
    | { ok: false; error: string } {
    const user = this.state.users.find((u) => u.id === input.userId);
    if (!user) return { ok: false, error: 'Account not found.' };
    if (user.emailVerified) {
      return { ok: false, error: 'Email is already verified. Use Security Settings to change it.' };
    }
    const nextEmail = normalizeEmail(input.newEmail);
    if (!isValidEmail(nextEmail)) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    const conflict = this.state.users.find(
      (u) => u.id !== user.id && (u.email === nextEmail || u.pendingEmail === nextEmail),
    );
    if (conflict) {
      return { ok: false, error: 'That email address is already registered.' };
    }
    user.email = nextEmail;
    user.updatedAt = new Date().toISOString();
    const { rawToken, expiresAt } = this.createTokenInternal(
      user.id,
      'email_verify',
      nextEmail,
      EMAIL_VERIFY_TTL_MS,
    );
    this.persist();
    return { ok: true, user: stripSensitiveUser(user), rawToken, expiresAt };
  }

  updateUserProfile(
    userId: string,
    updates: Partial<{
      displayName: string;
      username: string;
      avatarPreset: string;
      avatarDataUrl: string | null;
      bio: string;
      favouriteMovie: string;
      favouriteGenres: string[];
      favouriteArtists: string[];
      favouriteCinemaChains: string[];
      favouriteFormats: string[];
      preferredCity: CityName;
      preferredLanguages: string[];
      theme: 'dark' | 'light';
      profileAccent: string;
      notifications: Partial<NotificationPreferences>;
      privacy: Partial<PrivacySettings>;
      watchlist: DistrictMovie[];
      recentlyViewed: DistrictMovie[];
      moodHistory: string[];
      profileCompleted: boolean;
    }>,
  ): { ok: true; user: AuthUser } | { ok: false; error: string } {
    const user = this.state.users.find((u) => u.id === userId);
    if (!user) return { ok: false, error: 'Account not found.' };

    if (updates.displayName !== undefined) {
      const cleaned = updates.displayName.trim().slice(0, 64);
      if (cleaned.length < 2) {
        return { ok: false, error: 'Display name must be at least 2 characters.' };
      }
      user.displayName = cleaned;
    }

    if (updates.username !== undefined) {
      const check = validateUsername(updates.username);
      if (!check.valid) {
        return { ok: false, error: check.error || 'Invalid username.' };
      }
      const conflict = this.state.users.find(
        (u) => u.id !== userId && u.username.toLowerCase() === check.normalized,
      );
      if (conflict) {
        return { ok: false, error: 'That username is already taken.' };
      }
      user.username = check.normalized;
    }

    if (updates.avatarPreset !== undefined) {
      const validPreset = CURATED_AVATAR_PRESETS.some((p) => p.id === updates.avatarPreset);
      if (validPreset) {
        user.avatarPreset = updates.avatarPreset;
      }
    }

    if (updates.avatarDataUrl !== undefined) {
      const check = validateAvatarDataUrl(updates.avatarDataUrl);
      if (!check.valid) {
        return { ok: false, error: check.error || 'Invalid avatar image.' };
      }
      user.avatarDataUrl = check.value;
    }

    if (updates.bio !== undefined) user.bio = updates.bio.trim().slice(0, 280);
    if (updates.favouriteMovie !== undefined) {
      user.favouriteMovie = updates.favouriteMovie.trim().slice(0, 120);
    }
    if (Array.isArray(updates.favouriteGenres)) {
      user.favouriteGenres = updates.favouriteGenres
        .map((g) => String(g).trim().slice(0, 32))
        .filter(Boolean)
        .slice(0, 12);
    }
    if (Array.isArray(updates.favouriteArtists)) {
      user.favouriteArtists = updates.favouriteArtists
        .map((a) => String(a).trim().slice(0, 64))
        .filter(Boolean)
        .slice(0, 12);
    }
    if (Array.isArray(updates.favouriteCinemaChains)) {
      user.favouriteCinemaChains = updates.favouriteCinemaChains
        .map((c) => String(c).trim().slice(0, 48))
        .filter(Boolean)
        .slice(0, 10);
    }
    if (Array.isArray(updates.favouriteFormats)) {
      user.favouriteFormats = updates.favouriteFormats
        .map((f) => String(f).trim().slice(0, 32))
        .filter(Boolean)
        .slice(0, 10);
    }
    if (updates.preferredCity !== undefined) user.preferredCity = updates.preferredCity;
    if (Array.isArray(updates.preferredLanguages)) {
      const langs = updates.preferredLanguages
        .map((l) => String(l).trim().slice(0, 32))
        .filter(Boolean)
        .slice(0, 8);
      if (langs.length > 0) user.preferredLanguages = langs;
    }
    if (updates.theme === 'dark' || updates.theme === 'light') {
      user.theme = updates.theme;
    }
    if (updates.profileAccent && /^#[0-9a-fA-F]{6}$/.test(updates.profileAccent)) {
      user.profileAccent = updates.profileAccent;
    }
    if (updates.notifications) {
      user.notifications = {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        ...user.notifications,
        ...updates.notifications,
      };
    }
    if (updates.privacy) {
      user.privacy = {
        ...DEFAULT_PRIVACY_SETTINGS,
        ...user.privacy,
        ...updates.privacy,
      };
    }
    if (Array.isArray(updates.watchlist)) {
      user.watchlist = updates.watchlist.slice(0, 100);
    }
    if (Array.isArray(updates.recentlyViewed)) {
      user.recentlyViewed = updates.recentlyViewed.slice(0, 24);
    }
    if (Array.isArray(updates.moodHistory)) {
      user.moodHistory = Array.from(new Set(updates.moodHistory)).slice(0, 20);
    }
    if (typeof updates.profileCompleted === 'boolean') {
      user.profileCompleted = updates.profileCompleted;
    }

    user.updatedAt = new Date().toISOString();
    this.persist();
    return { ok: true, user: stripSensitiveUser(user) };
  }

  inspectOrMergeGuestData(input: {
    userId: string;
    guestData: GuestStatePayload;
    strategy?: GuestMergeStrategy;
  }):
    | {
        ok: true;
        applied: boolean;
        conflicts: ReturnType<typeof detectGuestMigrationConflicts>;
        user: AuthUser;
      }
    | { ok: false; error: string } {
    const user = this.state.users.find((u) => u.id === input.userId);
    if (!user) return { ok: false, error: 'Account not found.' };

    const conflicts = detectGuestMigrationConflicts(input.guestData, user);
    if (!input.strategy) {
      if (conflicts.hasConflicts) {
        return {
          ok: true,
          applied: false,
          conflicts,
          user: stripSensitiveUser(user),
        };
      }
      // No preference conflicts: safely auto-merge unique watchlist / recently viewed / mood items
      if (conflicts.hasGuestDataToMerge) {
        const merged = mergeGuestDataIntoUser(input.guestData, user, 'merge');
        Object.assign(user, merged, { updatedAt: new Date().toISOString() });
        this.persist();
      }
      return {
        ok: true,
        applied: true,
        conflicts,
        user: stripSensitiveUser(user),
      };
    }

    const merged = mergeGuestDataIntoUser(input.guestData, user, input.strategy);
    Object.assign(user, merged, { updatedAt: new Date().toISOString() });
    this.persist();

    return {
      ok: true,
      applied: true,
      conflicts,
      user: stripSensitiveUser(user),
    };
  }

  async deleteUserAccount(input: {
    userId: string;
    currentPassword: string;
    confirmPhrase: string;
  }): Promise<
    | { ok: true }
    | { ok: false; code: 'NOT_FOUND' | 'INVALID_PASSWORD' | 'INVALID_CONFIRMATION'; error: string }
  > {
    if (input.confirmPhrase.trim().toUpperCase() !== 'DELETE') {
      return {
        ok: false,
        code: 'INVALID_CONFIRMATION',
        error: 'Type DELETE to confirm permanent account deletion.',
      };
    }
    const user = this.state.users.find((u) => u.id === input.userId);
    if (!user) return { ok: false, code: 'NOT_FOUND', error: 'Account not found.' };

    const validPassword = await verifyPassword(input.currentPassword, user.passwordHash);
    if (!validPassword) {
      return { ok: false, code: 'INVALID_PASSWORD', error: 'Password is incorrect.' };
    }

    this.state.users = this.state.users.filter((u) => u.id !== user.id);
    this.state.sessions = this.state.sessions.filter((s) => s.userId !== user.id);
    this.state.tokens = this.state.tokens.filter((t) => t.userId !== user.id);
    this.persist();
    return { ok: true };
  }
}
