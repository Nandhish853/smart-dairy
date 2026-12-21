import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAuthCookieOptions,
  getClearAuthCookieOptions,
  hashPassword,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyPassword,
  verifyRefreshToken,
} from './auth.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../middleware/auth.js';

test('auth cookie options match clear cookie attributes', () => {
  const setOpts = getAuthCookieOptions(60000);
  const clearOpts = getClearAuthCookieOptions();
  assert.equal(clearOpts.httpOnly, setOpts.httpOnly);
  assert.equal(clearOpts.secure, setOpts.secure);
  assert.equal(clearOpts.sameSite, setOpts.sameSite);
  assert.equal(clearOpts.path, setOpts.path);
});

test('hashPassword hashes securely and verifyPassword validates correctly', async () => {
  const plain = 'SmartDairy#2026';
  const hash = await hashPassword(plain);

  assert.notEqual(hash, plain);
  assert.equal(await verifyPassword(plain, hash), true);
  assert.equal(await verifyPassword('WrongPassword!', hash), false);
});

test('access and refresh JWT tokens round-trip cleanly', () => {
  const access = signAccessToken({
    sub: 'user-123',
    role: 'SUPER_ADMIN',
    email: 'admin@smartdairy.local',
  });
  const decoded = verifyAccessToken(access);
  assert.equal(decoded.sub, 'user-123');
  assert.equal(decoded.role, 'SUPER_ADMIN');
  assert.equal(decoded.email, 'admin@smartdairy.local');

  const { token: refresh } = signRefreshToken('user-123');
  const decodedRefresh = verifyRefreshToken(refresh);
  assert.equal(decodedRefresh.sub, 'user-123');
  assert.equal(hashToken(refresh).length, 64);
});

test('RBAC middleware enforces authentication and role checks', () => {
  let statusCode = 0;
  let jsonBody: unknown = null;
  let nextCalled = false;

  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(body: unknown) {
      jsonBody = body;
      return this;
    },
  } as unknown as import('express').Response;

  // 1. Unauthenticated request -> 401
  const unauthReq = { cookies: {}, headers: {} } as unknown as AuthenticatedRequest;
  requireAuth(unauthReq, res, () => {
    nextCalled = true;
  });
  assert.equal(statusCode, 401);
  assert.equal(nextCalled, false);
  assert.ok(jsonBody);

  // 2. Authenticated CUSTOMER hitting SUPER_ADMIN route -> 403
  const token = signAccessToken({ sub: 'cust-1', role: 'CUSTOMER', email: 'c@test.com' });
  const custReq = {
    cookies: { sd_access_token: token },
    headers: {},
  } as unknown as AuthenticatedRequest;

  nextCalled = false;
  requireAuth(custReq, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);

  nextCalled = false;
  requireRole('ADMIN', 'SUPER_ADMIN')(custReq, res, () => {
    nextCalled = true;
  });
  assert.equal(statusCode, 403);
  assert.equal(nextCalled, false);

  // 3. Authenticated SUPER_ADMIN hitting SUPER_ADMIN route -> passes
  const adminToken = signAccessToken({ sub: 'adm-1', role: 'SUPER_ADMIN', email: 'a@test.com' });
  const adminReq = {
    cookies: { sd_access_token: adminToken },
    headers: {},
  } as unknown as AuthenticatedRequest;

  nextCalled = false;
  requireAuth(adminReq, res, () => {});
  requireRole('ADMIN', 'SUPER_ADMIN')(adminReq, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});
