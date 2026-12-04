import express from 'express';
import { z } from 'zod';
import type { CityName } from '../../domain/types';
import type { GuestMergeStrategy, GuestStatePayload } from '../../domain/authTypes';
import { AuthStore } from './authStore';
import { dispatchAuthEmail } from './authMailer';
import { normalizeEmail } from '../../utils/passwordPolicy';

export const SESSION_COOKIE_NAME = 'cinescope_sid';

const CITIES: [CityName, ...CityName[]] = [
  'Mumbai',
  'Delhi NCR',
  'Bengaluru',
  'Chennai',
  'Hyderabad',
  'Pune',
  'Kolkata',
  'Ahmedabad',
  'Kochi',
  'Coimbatore',
  'Jaipur',
  'Lucknow',
  'Chandigarh',
  'Indore',
  'Visakhapatnam',
];

const guestMovieSchema = z
  .object({
    districtMovieId: z.string().min(1).max(80),
    title: z.string().min(1).max(200),
    posterUrl: z.string().nullable().optional(),
    languages: z.array(z.string().max(40)).optional().default([]),
    genres: z.array(z.string().max(40)).optional().default([]),
    releaseDate: z.string().nullable().optional(),
    certification: z.string().nullable().optional(),
  })
  .passthrough();

const guestDataSchema = z.object({
  preferredCity: z.enum(CITIES),
  theme: z.enum(['dark', 'light']),
  watchlist: z.array(guestMovieSchema).max(100).default([]),
  recentlyViewed: z.array(guestMovieSchema).max(24).default([]),
  moodHistory: z.array(z.string().max(48)).max(20).default([]),
});

const signupSchema = z.object({
  displayName: z.string().min(2).max(64),
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
  rememberMe: z.boolean().optional().default(true),
  preferredCity: z.enum(CITIES).optional(),
  theme: z.enum(['dark', 'light']).optional(),
  guestData: guestDataSchema.optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().optional().default(true),
  guestData: guestDataSchema.optional(),
});

const forgotPasswordSchema = z.object({
  email: z.string().email().max(254),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16).max(256),
  newPassword: z.string().min(8).max(128),
});

const verifyTokenSchema = z.object({
  token: z.string().min(16).max(256),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

const changeEmailSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newEmail: z.string().email().max(254),
});

const updateSignupEmailSchema = z.object({
  newEmail: z.string().email().max(254),
});

const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  confirmPhrase: z.string().min(1).max(32),
});

const profilePatchSchema = z.object({
  displayName: z.string().min(2).max(64).optional(),
  username: z.string().min(3).max(25).optional(),
  avatarPreset: z.string().max(40).optional(),
  avatarDataUrl: z.string().max(520_000).nullable().optional(),
  bio: z.string().max(280).optional(),
  favouriteMovie: z.string().max(120).optional(),
  favouriteGenres: z.array(z.string().max(32)).max(12).optional(),
  favouriteArtists: z.array(z.string().max(64)).max(12).optional(),
  favouriteCinemaChains: z.array(z.string().max(48)).max(10).optional(),
  favouriteFormats: z.array(z.string().max(32)).max(10).optional(),
  preferredCity: z.enum(CITIES).optional(),
  preferredLanguages: z.array(z.string().max(32)).max(8).optional(),
  theme: z.enum(['dark', 'light']).optional(),
  profileAccent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  notifications: z
    .object({
      bookingUpdates: z.boolean().optional(),
      movieReleases: z.boolean().optional(),
      favouriteMovieUpdates: z.boolean().optional(),
      watchlistAlerts: z.boolean().optional(),
      cinemaUpdates: z.boolean().optional(),
      recommendations: z.boolean().optional(),
      communityActivity: z.boolean().optional(),
      emailNotifications: z.boolean().optional(),
    })
    .optional(),
  privacy: z
    .object({
      profileVisibility: z.enum(['public', 'private']).optional(),
      watchlistVisibility: z.enum(['public', 'private']).optional(),
      reviewsVisibility: z.enum(['public', 'private']).optional(),
      diaryVisibility: z.enum(['public', 'private']).optional(),
    })
    .optional(),
  watchlist: z.array(guestMovieSchema).max(100).optional(),
  recentlyViewed: z.array(guestMovieSchema).max(24).optional(),
  moodHistory: z.array(z.string().max(48)).max(20).optional(),
  profileCompleted: z.boolean().optional(),
});

const migrateGuestSchema = z.object({
  guestData: guestDataSchema,
  strategy: z.enum(['merge', 'keep_account', 'prefer_guest']).optional(),
});

/**
 * Simple in-memory sliding-window rate limiter keyed by action + IP / normalized email.
 */
class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();

  check(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    const cutoff = now - windowMs;
    const prev = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (prev.length >= maxRequests) {
      const oldest = prev[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      this.hits.set(key, prev);
      return { allowed: false, retryAfterSeconds };
    }
    prev.push(now);
    this.hits.set(key, prev);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractSessionToken(req: express.Request): string | null {
  const cookies = parseCookieHeader(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token.length >= 16) return token;
  }
  return null;
}

function isHttpsRequest(req: express.Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || forwardedProto.includes('https');
}

function setSessionCookie(
  req: express.Request,
  res: express.Response,
  rawToken: string,
  rememberMe: boolean,
): void {
  const maxAgeSec = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
  const secure = isHttpsRequest(req);
  const directives = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) {
    directives.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    directives.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', directives.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const secure = isHttpsRequest(req);
  const directives = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    directives.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    directives.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', directives.join('; '));
}

function resolveAppBaseUrl(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL' && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function getClientIp(req: express.Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'local';
}

function verifyCsrfProtection(req: express.Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'CineScope') return true;

  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  // Allow non-browser / Bearer-authenticated API calls without cookies
  if (!req.headers.cookie) return true;
  return false;
}

export function createAuthRouter(options: {
  store: AuthStore;
  onUserDeleted?: (userId: string) => void;
}): express.Router {
  const { store, onUserDeleted } = options;
  const router = express.Router();
  const limiter = new SlidingWindowRateLimiter();

  const googleOAuthConfigured = () =>
    Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());

  // Enforce CSRF check on all cookie-authenticated mutations
  router.use((req, res, next) => {
    if (!verifyCsrfProtection(req)) {
      return res.status(403).json({ error: 'Cross-site request rejected. Please refresh and try again.' });
    }
    return next();
  });

  // GET /api/auth/me
  router.get('/me', (req, res) => {
    const token = extractSessionToken(req);
    const resolved = store.resolveSession(token);
    if (!resolved) {
      return res.json({
        authenticated: false,
        user: null,
        sessionExpired: Boolean(token),
        googleOAuthConfigured: googleOAuthConfigured(),
      });
    }
    return res.json({
      authenticated: true,
      user: resolved.user,
      sessionId: resolved.session.id,
      sessionExpiresAt: resolved.session.expiresAt,
      googleOAuthConfigured: googleOAuthConfigured(),
    });
  });

  // POST /api/auth/signup
  router.post('/signup', async (req, res) => {
    const ip = getClientIp(req);
    const ipLimit = limiter.check(`signup:ip:${ip}`, 12, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return res.status(429).json({
        error: `Too many account creation attempts. Try again in ${ipLimit.retryAfterSeconds}s.`,
        retryAfterSeconds: ipLimit.retryAfterSeconds,
      });
    }

    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({
        error: firstIssue?.message || 'Please check your registration details.',
      });
    }

    const { displayName, email, password, rememberMe, preferredCity, theme, guestData } =
      parsed.data;

    const created = await store.createUser({
      displayName,
      email,
      password,
      preferredCity,
      theme,
      guestData: guestData as unknown as GuestStatePayload | undefined,
    });

    if (!created.ok) {
      const status = created.code === 'EMAIL_EXISTS' ? 409 : 400;
      return res.status(status).json({ error: created.error, code: created.code });
    }

    const { rawToken: sessionToken, session } = store.createSession({
      userId: created.user.id,
      rememberMe,
      userAgent: req.headers['user-agent'],
      ipAddress: ip,
    });
    setSessionCookie(req, res, sessionToken, rememberMe);

    const verifyUrl = `${resolveAppBaseUrl(req)}/verify-email?token=${encodeURIComponent(created.verificationToken)}`;
    const emailDelivery = await dispatchAuthEmail({
      kind: 'verify_email',
      toEmail: created.user.email,
      displayName: created.user.displayName,
      actionUrl: verifyUrl,
      expiresAt: created.verificationExpiresAt,
    });

    return res.status(201).json({
      user: created.user,
      sessionId: session.id,
      sessionToken,
      verificationDelivery: emailDelivery,
    });
  });

  // POST /api/auth/login
  router.post('/login', async (req, res) => {
    const ip = getClientIp(req);
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a valid email and password.' });
    }

    const normalizedEmail = normalizeEmail(parsed.data.email);
    const ipLimit = limiter.check(`login:ip:${ip}`, 25, 15 * 60 * 1000);
    const emailLimit = limiter.check(`login:email:${normalizedEmail}`, 10, 15 * 60 * 1000);
    if (!ipLimit.allowed || !emailLimit.allowed) {
      const retryAfterSeconds = Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds);
      return res.status(429).json({
        error: `Too many sign-in attempts. Please wait ${retryAfterSeconds}s and try again.`,
        retryAfterSeconds,
      });
    }

    const auth = await store.authenticateUser({
      email: normalizedEmail,
      password: parsed.data.password,
    });
    if (!auth.ok) {
      return res.status(401).json({ error: auth.error });
    }

    const { rawToken: sessionToken, session } = store.createSession({
      userId: auth.user.id,
      rememberMe: parsed.data.rememberMe,
      userAgent: req.headers['user-agent'],
      ipAddress: ip,
    });
    setSessionCookie(req, res, sessionToken, parsed.data.rememberMe);

    let finalUser = auth.user;
    let guestMigration:
      | { applied: boolean; conflicts: ReturnType<AuthStore['inspectOrMergeGuestData']> extends infer R ? R extends { ok: true; conflicts: infer C } ? C : never : never }
      | null = null;

    if (parsed.data.guestData) {
      const migration = store.inspectOrMergeGuestData({
        userId: auth.user.id,
        guestData: parsed.data.guestData as unknown as GuestStatePayload,
      });
      if (migration.ok) {
        finalUser = migration.user;
        guestMigration = { applied: migration.applied, conflicts: migration.conflicts };
      }
    }

    return res.json({
      user: finalUser,
      sessionId: session.id,
      sessionToken,
      guestMigration,
    });
  });

  // POST /api/auth/logout
  router.post('/logout', (req, res) => {
    const token = extractSessionToken(req);
    const resolved = store.resolveSession(token);
    if (resolved) {
      store.revokeSession(resolved.user.id, resolved.session.id);
    }
    clearSessionCookie(req, res);
    return res.json({ ok: true });
  });

  // POST /api/auth/logout-all
  router.post('/logout-all', (req, res) => {
    const resolved = store.resolveSession(extractSessionToken(req));
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const revokedCount = store.revokeAllSessionsForUser(resolved.user.id);
    clearSessionCookie(req, res);
    return res.json({ ok: true, revokedCount });
  });

  // GET /api/auth/sessions
  router.get('/sessions', (req, res) => {
    const resolved = store.resolveSession(extractSessionToken(req));
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const sessions = store.listSessionsForUser(resolved.user.id, resolved.session.id);
    return res.json({ sessions });
  });

  // DELETE /api/auth/sessions/:sessionId
  router.delete('/sessions/:sessionId', (req, res) => {
    const resolved = store.resolveSession(extractSessionToken(req));
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const sessionId = String(req.params.sessionId || '').trim();
    const removed = store.revokeSession(resolved.user.id, sessionId);
    if (!removed) {
      return res.status(404).json({ error: 'Session not found.' });
    }
    const signedOutCurrent = sessionId === resolved.session.id;
    if (signedOutCurrent) {
      clearSessionCookie(req, res);
    }
    return res.json({
      ok: true,
      signedOutCurrent,
      sessions: signedOutCurrent
        ? []
        : store.listSessionsForUser(resolved.user.id, resolved.session.id),
    });
  });

  // POST /api/auth/verify-email
  router.post('/verify-email', (req, res) => {
    const ip = getClientIp(req);
    const limit = limiter.check(`verify:ip:${ip}`, 30, 15 * 60 * 1000);
    if (!limit.allowed) {
      return res.status(429).json({
        error: `Too many verification attempts. Please wait ${limit.retryAfterSeconds}s.`,
      });
    }

    const parsed = verifyTokenSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'invalid', message: 'Verification token is missing or malformed.' });
    }

    const result = store.verifyEmailToken(parsed.data.token);
    const httpStatus =
      result.status === 'verified' || result.status === 'already_verified'
        ? 200
        : result.status === 'expired'
          ? 410
          : 400;
    return res.status(httpStatus).json(result);
  });

  // POST /api/auth/resend-verification
  router.post('/resend-verification', async (req, res) => {
    const resolved = store.resolveSession(extractSessionToken(req));
    if (!resolved) {
      return res.status(401).json({ error: 'Please sign in to resend a verification email.' });
    }

    const created = store.createResendVerificationToken(resolved.user.id);
    if (!created.ok) {
      const status =
        created.code === 'COOLDOWN' ? 429 : created.code === 'ALREADY_VERIFIED' ? 400 : 404;
      return res.status(status).json({
        error: created.error,
        retryAfterSeconds: created.retryAfterSeconds,
      });
    }

    const verifyUrl = `${resolveAppBaseUrl(req)}/verify-email?token=${encodeURIComponent(created.rawToken)}`;
    const verificationDelivery = await dispatchAuthEmail({
      kind: 'verify_email',
      toEmail: created.email,
      displayName: created.displayName,
      actionUrl: verifyUrl,
      expiresAt: created.expiresAt,
    });

    return res.json({
      ok: true,
      message: `A fresh verification link has been prepared for ${created.email}.`,
      verificationDelivery,
    });
  });

  // POST /api/auth/update-signup-email (allows changing email while still unverified)
  router.post('/update-signup-email', async (req, res) => {
    const resolved = store.resolveSession(extractSessionToken(req));
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const parsed = updateSignupEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const updated = store.updateUnverifiedSignupEmail({
      userId: resolved.user.id,
      newEmail: parsed.data.newEmail,
    });
    if (!updated.ok) {
      return res.status(400).json({ error: updated.error });
    }
    const verifyUrl = `${resolveAppBaseUrl(req)}/verify-email?token=${encodeURIComponent(updated.rawToken)}`;
    const verificationDelivery = await dispatchAuthEmail({
      kind: 'verify_email',
      toEmail: updated.user.email,
      displayName: updated.user.displayName,
      actionUrl: verifyUrl,
      expiresAt: updated.expiresAt,
    });
    return res.json({
      user: updated.user,
      verificationDelivery,
    });
  });

  // POST /api/auth/forgot-password (non-enumerating response)
  router.post('/forgot-password', async (req, res) => {
    const ip = getClientIp(req);
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const normalizedEmail = normalizeEmail(parsed.data.email);
    const ipLimit = limiter.check(`forgot:ip:${ip}`, 12, 15 * 60 * 1000);
    const emailLimit = limiter.check(`forgot:email:${normalizedEmail}`, 5, 15 * 60 * 1000);
    if (!ipLimit.allowed || !emailLimit.allowed) {
      const retryAfterSeconds = Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds);
      return res.status(429).json({
        error: `Please wait ${retryAfterSeconds}s before requesting another password reset.`,
        retryAfterSeconds,
      });
    }

    const genericMessage =
      'If an account exists for that email address, a single-use password reset link has been prepared.';

    const tokenResult = store.createPasswordResetTokenByEmail(normalizedEmail);
    if (!tokenResult.found || !tokenResult.rawToken || !tokenResult.email || !tokenResult.expiresAt) {
      return res.json({
        ok: true,
        message: genericMessage,
      });
    }

    const resetUrl = `${resolveAppBaseUrl(req)}/reset-password?token=${encodeURIComponent(tokenResult.rawToken)}`;
    const resetDelivery = await dispatchAuthEmail({
      kind: 'reset_password',
      toEmail: tokenResult.email,
      displayName: tokenResult.displayName || 'CineScope Member',
      actionUrl: resetUrl,
      expiresAt: tokenResult.expiresAt,
    });

    return res.json({
      ok: true,
      message: genericMessage,
      resetDelivery,
    });
  });

  // GET /api/auth/reset-password/validate
  router.get('/reset-password/validate', (req, res) => {
    const token = String(req.query.token || '').trim();
    const check = store.validatePasswordResetToken(token);
    return res.status(check.valid ? 200 : check.status === 'expired' ? 410 : 400).json(check);
  });

  // POST /api/auth/reset-password
  router.post('/reset-password', async (req, res) => {
    const ip = getClientIp(req);
    const limit = limiter.check(`reset:ip:${ip}`, 15, 15 * 60 * 1000);
    if (!limit.allowed) {
      return res.status(429).json({
        error: `Too many password reset attempts. Please wait ${limit.retryAfterSeconds}s.`,
      });
    }

    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide a valid reset token and new password.' });
    }

    const result = await store.consumePasswordResetToken(
      parsed.data.token,
      parsed.data.newPassword,
    );
    if (!result.ok) {
      const status = result.code === 'EXPIRED' ? 410 : 400;
      return res.status(status).json({ error: result.error, code: result.code });
    }

    clearSessionCookie(req, res);
    return res.json({ ok: true, message: result.message });
  });

  // PATCH /api/auth/profile
  router.patch('/profile', (req, res) => {
    const resolved = store.resolveSession(extractSessionToken(req));
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const parsed = profilePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return res.status(400).json({ error: issue?.message || 'Invalid profile update payload.' });
    }
    const updated = store.updateUserProfile(resolved.user.id, parsed.data as Parameters<AuthStore['updateUserProfile']>[1]);
    if (!updated.ok) {
      return res.status(400).json({ error: updated.error });
    }
    return res.json({ user: updated.user });
  });

  // POST /api/auth/migrate-guest
  router.post('/migrate-guest', (req, res) => {
    const resolved = store.resolveSession(extractSessionToken(req));
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const parsed = migrateGuestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid guest migration payload.' });
    }
    const result = store.inspectOrMergeGuestData({
      userId: resolved.user.id,
      guestData: parsed.data.guestData as unknown as GuestStatePayload,
      strategy: parsed.data.strategy as GuestMergeStrategy | undefined,
    });
    if (!result.ok) {
      return res.status(404).json({ error: result.error });
    }
    return res.json(result);
  });

  // POST /api/auth/change-password
  router.post('/change-password', async (req, res) => {
    const resolved = store.resolveSession(extractSessionToken(req));
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please fill in your current and new passwords.' });
    }
    const result = await store.changePassword({
      userId: resolved.user.id,
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.newPassword,
      keepSessionId: resolved.session.id,
    });
    if (!result.ok) {
      const status = result.code === 'INVALID_CURRENT' ? 401 : 400;
      return res.status(status).json({ error: result.error, code: result.code });
    }
    return res.json({
      ok: true,
      revokedOtherSessions: result.revokedOtherSessions,
      message: 'Password updated successfully.',
    });
  });

  // POST /api/auth/change-email
  router.post('/change-email', async (req, res) => {
    const resolved = store.resolveSession(extractSessionToken(req));
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const parsed = changeEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide your current password and a valid new email.' });
    }
    const result = await store.requestEmailChange({
      userId: resolved.user.id,
      currentPassword: parsed.data.currentPassword,
      newEmail: parsed.data.newEmail,
    });
    if (!result.ok) {
      const status =
        result.code === 'INVALID_PASSWORD' ? 401 : result.code === 'EMAIL_EXISTS' ? 409 : 400;
      return res.status(status).json({ error: result.error, code: result.code });
    }
    const confirmUrl = `${resolveAppBaseUrl(req)}/confirm-email-change?token=${encodeURIComponent(result.rawToken)}`;
    const delivery = await dispatchAuthEmail({
      kind: 'change_email',
      toEmail: result.targetEmail,
      displayName: result.user.displayName,
      actionUrl: confirmUrl,
      expiresAt: result.expiresAt,
    });
    return res.json({
      ok: true,
      user: result.user,
      delivery,
      message: `Confirm the verification link sent to ${result.targetEmail} to complete your email change.`,
    });
  });

  // POST /api/auth/confirm-email-change
  router.post('/confirm-email-change', (req, res) => {
    const parsed = verifyTokenSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ status: 'invalid', message: 'Email-change token is missing or invalid.' });
    }
    const result = store.confirmEmailChangeToken(parsed.data.token);
    const status =
      result.status === 'confirmed' ? 200 : result.status === 'expired' ? 410 : result.status === 'conflict' ? 409 : 400;
    return res.status(status).json(result);
  });

  // DELETE /api/auth/account
  router.delete('/account', async (req, res) => {
    const resolved = store.resolveSession(extractSessionToken(req));
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const parsed = deleteAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter your password and type DELETE to confirm.' });
    }
    const result = await store.deleteUserAccount({
      userId: resolved.user.id,
      currentPassword: parsed.data.currentPassword,
      confirmPhrase: parsed.data.confirmPhrase,
    });
    if (!result.ok) {
      const status = result.code === 'INVALID_PASSWORD' ? 401 : 400;
      return res.status(status).json({ error: result.error, code: result.code });
    }
    onUserDeleted?.(resolved.user.id);
    clearSessionCookie(req, res);
    return res.json({
      ok: true,
      message: 'Your CineScope account and all active sessions have been permanently deleted.',
    });
  });

  return router;
}
