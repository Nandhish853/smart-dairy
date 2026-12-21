import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import {
  getAuthCookieOptions,
  getClearAuthCookieOptions,
  hashPassword,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
  type PreferredLanguage,
  type UserRole,
  type UserStatus,
} from '../../utils/auth.js';

export const authRouter = Router();

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please try again in 15 minutes.',
    },
  },
});

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
    phone: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s]{8,20}$/, 'Please enter a valid phone number')
      .optional()
      .or(z.literal('')),
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
    role: z.enum(['CUSTOMER', 'FARMER']).default('CUSTOMER'),
    preferredLanguage: z.enum(['en', 'te', 'hi']).default('en'),
    farmName: z.string().trim().min(2).max(150).optional(),
    farmLocation: z.string().trim().min(2).max(255).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'FARMER') {
      if (!data.farmName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Farm name is required for farmer registration.',
          path: ['farmName'],
        });
      }
      if (!data.farmLocation) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Farm location is required for farmer registration.',
          path: ['farmLocation'],
        });
      }
    }
  });

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

interface DbUserRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  password_hash: string;
  role: UserRole;
  status: UserStatus;
  preferred_language: PreferredLanguage;
}

function toSafeUser(row: DbUserRow) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    status: row.status,
    preferredLanguage: row.preferred_language,
  };
}

function ensureDatabase(res: import('express').Response): NonNullable<typeof pool> | null {
  if (!pool) {
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'PostgreSQL DATABASE_URL is not configured yet.',
      },
    });
    return null;
  }
  return pool;
}

// POST /api/v1/auth/register
authRouter.post('/register', authRateLimiter, async (req, res) => {
  const db = ensureDatabase(res);
  if (!db) return;

  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid registration data.',
        details: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  const input = parsed.data;
  const client = await db.connect();

  try {
    const existing = await client.query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1',
      [input.email],
    );
    if (existing.rows.length > 0) {
      res.status(409).json({
        success: false,
        error: {
          code: 'EMAIL_EXISTS',
          message: 'An account with this email already exists.',
        },
      });
      return;
    }

    const passwordHash = await hashPassword(input.password);

    await client.query('BEGIN');

    const userResult = await client.query<DbUserRow>(
      `INSERT INTO users (full_name, email, phone, password_hash, role, status, preferred_language)
       VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6)
       RETURNING id, full_name, email, phone, password_hash, role, status, preferred_language`,
      [
        input.fullName,
        input.email,
        input.phone || null,
        passwordHash,
        input.role,
        input.preferredLanguage,
      ],
    );

    const user = userResult.rows[0];

    if (input.role === 'FARMER') {
      await client.query(
        `INSERT INTO farmer_profiles (user_id, farm_name, farm_location, verification_status)
         VALUES ($1, $2, $3, 'PENDING')`,
        [user.id, input.farmName, input.farmLocation],
      );
    }

    const accessToken = signAccessToken({ sub: user.id, role: user.role, email: user.email });
    const { token: refreshToken, expiresAt } = signRefreshToken(user.id);

    await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [user.id, hashToken(refreshToken), expiresAt],
    );

    await client.query('COMMIT');

    res.cookie('sd_access_token', accessToken, getAuthCookieOptions(15 * 60 * 1000));
    res.cookie('sd_refresh_token', refreshToken, getAuthCookieOptions(7 * 24 * 60 * 60 * 1000));

    res.status(201).json({
      success: true,
      data: {
        user: toSafeUser(user),
        accessToken,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Register error:', err);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Could not complete registration. Please try again.',
      },
    });
  } finally {
    client.release();
  }
});

// POST /api/v1/auth/login
authRouter.post('/login', authRateLimiter, async (req, res) => {
  const db = ensureDatabase(res);
  if (!db) return;

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid login credentials.',
      },
    });
    return;
  }

  const { email, password } = parsed.data;

  try {
    const result = await db.query<DbUserRow>(
      `SELECT id, full_name, email, phone, password_hash, role, status, preferred_language
       FROM users
       WHERE email = $1`,
      [email],
    );

    const user = result.rows[0];
    if (!user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.',
        },
      });
      return;
    }

    const validPassword = await verifyPassword(password, user.password_hash);
    if (!validPassword) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.',
        },
      });
      return;
    }

    if (user.status === 'BLOCKED' || user.status === 'SUSPENDED') {
      res.status(403).json({
        success: false,
        error: {
          code: 'ACCOUNT_DISABLED',
          message: `Your account is currently ${user.status.toLowerCase()}. Please contact support.`,
        },
      });
      return;
    }

    const accessToken = signAccessToken({ sub: user.id, role: user.role, email: user.email });
    const { token: refreshToken, expiresAt } = signRefreshToken(user.id);

    await db.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [user.id, hashToken(refreshToken), expiresAt],
    );

    res.cookie('sd_access_token', accessToken, getAuthCookieOptions(15 * 60 * 1000));
    res.cookie('sd_refresh_token', refreshToken, getAuthCookieOptions(7 * 24 * 60 * 60 * 1000));

    res.json({
      success: true,
      data: {
        user: toSafeUser(user),
        accessToken,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to sign in right now.',
      },
    });
  }
});

// POST /api/v1/auth/refresh
authRouter.post('/refresh', async (req, res) => {
  const db = ensureDatabase(res);
  if (!db) return;

  const refreshToken = req.cookies?.sd_refresh_token as string | undefined;
  if (!refreshToken) {
    res.status(401).json({
      success: false,
      error: { code: 'NO_REFRESH_TOKEN', message: 'Refresh token missing.' },
    });
    return;
  }

  try {
    verifyRefreshToken(refreshToken);
    const tokenHash = hashToken(refreshToken);

    const tokenRow = await db.query<{ id: string; user_id: string }>(
      `SELECT id, user_id
       FROM refresh_tokens
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()`,
      [tokenHash],
    );

    if (tokenRow.rows.length === 0) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_REFRESH_TOKEN', message: 'Session expired. Please sign in again.' },
      });
      return;
    }

    const userResult = await db.query<DbUserRow>(
      `SELECT id, full_name, email, phone, password_hash, role, status, preferred_language
       FROM users WHERE id = $1`,
      [tokenRow.rows[0].user_id],
    );

    const user = userResult.rows[0];
    if (!user || user.status === 'BLOCKED' || user.status === 'SUSPENDED') {
      res.status(403).json({
        success: false,
        error: { code: 'ACCOUNT_DISABLED', message: 'Account is disabled.' },
      });
      return;
    }

    const newAccessToken = signAccessToken({ sub: user.id, role: user.role, email: user.email });
    const { token: newRefreshToken, expiresAt } = signRefreshToken(user.id);

    await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [
      tokenRow.rows[0].id,
    ]);
    await db.query(
      'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
      [user.id, hashToken(newRefreshToken), expiresAt],
    );

    res.cookie('sd_access_token', newAccessToken, getAuthCookieOptions(15 * 60 * 1000));
    res.cookie(
      'sd_refresh_token',
      newRefreshToken,
      getAuthCookieOptions(7 * 24 * 60 * 60 * 1000),
    );

    res.json({ success: true, data: { user: toSafeUser(user), accessToken: newAccessToken } });
  } catch {
    res.status(401).json({
      success: false,
      error: { code: 'INVALID_REFRESH_TOKEN', message: 'Invalid refresh token.' },
    });
  }
});

// POST /api/v1/auth/logout
authRouter.post('/logout', async (req, res) => {
  const refreshToken = req.cookies?.sd_refresh_token as string | undefined;
  if (pool && refreshToken) {
    await pool
      .query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1', [
        hashToken(refreshToken),
      ])
      .catch(() => {});
  }

  const clearOpts = getClearAuthCookieOptions();
  res.clearCookie('sd_access_token', clearOpts);
  res.clearCookie('sd_refresh_token', clearOpts);
  res.json({ success: true, data: { loggedOut: true } });
});

// GET /api/v1/auth/me
authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = ensureDatabase(res);
  if (!db) return;

  try {
    const result = await db.query<DbUserRow>(
      `SELECT id, full_name, email, phone, password_hash, role, status, preferred_language
       FROM users WHERE id = $1`,
      [req.user!.sub],
    );

    const user = result.rows[0];
    if (!user) {
      res.status(404).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found.' },
      });
      return;
    }

    let farmerProfile = null;
    if (user.role === 'FARMER') {
      const fp = await db.query(
        `SELECT farm_name, farm_location, city, state, verification_status
         FROM farmer_profiles WHERE user_id = $1`,
        [user.id],
      );
      farmerProfile = fp.rows[0] || null;
    }

    res.json({
      success: true,
      data: {
        user: toSafeUser(user),
        farmerProfile,
      },
    });
  } catch (err) {
    console.error('Auth me error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not load user profile.' },
    });
  }
});
