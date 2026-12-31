import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { app } from "../dist/app.js";
import { env } from "../dist/config/env.js";
import { authenticate, optionalAuthenticate } from "../dist/middleware/authenticate.js";
import { requireRole } from "../dist/middleware/requireRole.js";
import { hashPassword, issueToken, verifyPassword } from "../dist/services/authService.js";
import { avatarUrlSchema } from "../dist/services/avatarUrl.js";

async function invokeAuthenticate({ authorization, cookie } = {}) {
  let status;
  let body;
  let nextCalled = false;
  const request = {
    header: (name) => name === "authorization" ? authorization : undefined,
    headers: { cookie },
  };
  const response = {
    status(code) {
      status = code;
      return this;
    },
    json(value) {
      body = value;
      return this;
    },
  };
  await authenticate(request, response, () => { nextCalled = true; });
  return { status, body, nextCalled };
}

test("passwords are hashed and verified without storing the original", async () => {
  const password = "test-password-123";
  const passwordHash = await hashPassword(password);

  assert.notEqual(passwordHash, password);
  assert.equal(await verifyPassword(password, passwordHash), true);
  assert.equal(await verifyPassword("wrong-password", passwordHash), false);
});

test("password hashing avoids bcrypt's 72-byte truncation and verifies legacy hashes", async () => {
  const sharedPrefix = "😀".repeat(18);
  const passwordHash = await hashPassword(`${sharedPrefix}a`);

  assert.equal(await verifyPassword(`${sharedPrefix}a`, passwordHash), true);
  assert.equal(await verifyPassword(`${sharedPrefix}b`, passwordHash), false);

  const legacyHash = await bcrypt.hash("legacy-password", 12);
  assert.equal(await verifyPassword("legacy-password", legacyHash), true);
  const longLegacyPassword = "😀".repeat(20);
  const longLegacyHash = await bcrypt.hash(longLegacyPassword, 12);
  assert.equal(await verifyPassword(longLegacyPassword, longLegacyHash), true);
});

test("profile avatars must use the HTTPS ImgBB image host", () => {
  assert.equal(avatarUrlSchema.safeParse("https://i.ibb.co/path/avatar.png").success, true);
  assert.equal(avatarUrlSchema.safeParse("https://attacker.example/pixel").success, false);
  assert.equal(avatarUrlSchema.safeParse("https://i.ibb.co.attacker.example/pixel").success, false);
  assert.equal(avatarUrlSchema.safeParse("http://i.ibb.co/path/avatar.png").success, false);
  assert.equal(avatarUrlSchema.safeParse("https://user@i.ibb.co/path/avatar.png").success, false);
});

test("issued JWTs identify the user and expire after seven days", () => {
  const userId = "507f1f77bcf86cd799439011";
  const token = issueToken(userId);
  const payload = jwt.verify(token, env.JWT_SECRET);

  assert.equal(payload.sub, userId);
  assert.equal(payload.exp - payload.iat, 7 * 24 * 60 * 60);

  const expiredToken = jwt.sign({}, env.JWT_SECRET, { subject: userId, expiresIn: -1 });
  assert.throws(() => jwt.verify(expiredToken, env.JWT_SECRET), jwt.TokenExpiredError);
});

test("missing, invalid, and expired JWTs are rejected before database access", async () => {
  const missing = await invokeAuthenticate({});
  assert.equal(missing.status, 401);

  const invalid = await invokeAuthenticate({ authorization: "Bearer not-a-jwt" });
  assert.equal(invalid.status, 401);

  const expiredToken = jwt.sign({}, env.JWT_SECRET, {
    subject: "507f1f77bcf86cd799439011",
    expiresIn: -1,
  });
  const expired = await invokeAuthenticate({ authorization: `Bearer ${expiredToken}` });
  assert.equal(expired.status, 401);
});

test("optional authentication treats an invalid token as anonymous and clears the stale cookie", async () => {
  let cleared = false;
  let nextCalled = false;
  const request = {
    header: () => undefined,
    headers: { cookie: "lifedrop-session=not-a-jwt" },
  };
  const response = {
    clearCookie(name) {
      if (name === "lifedrop-session") cleared = true;
      return this;
    },
  };
  await optionalAuthenticate(request, response, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(cleared, true);
  assert.equal(request.user, undefined);
});

test("role middleware permits only explicitly allowed roles", () => {
  function checkRole(role, allowedRoles) {
    let status;
    let nextCalled = false;
    const request = role ? { user: { role } } : {};
    const response = {
      status(code) {
        status = code;
        return this;
      },
      json() {
        return this;
      },
    };
    requireRole(...allowedRoles)(request, response, () => { nextCalled = true; });
    return { status, nextCalled };
  }

  assert.deepEqual(checkRole("admin", ["admin"]), { status: undefined, nextCalled: true });
  assert.equal(checkRole("donor", ["admin"]).status, 403);
  assert.equal(checkRole("volunteer", ["admin"]).status, 403);
  assert.equal(checkRole("donor", ["donor"]).nextCalled, true);
  assert.equal(checkRole(undefined, ["donor"]).status, 403);
});

test("HTTP smoke checks cover health, CORS, origin protection, Google setup, and logout", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const health = await fetch(`${baseUrl}/api/health`, {
    headers: { origin: "http://localhost:3000" },
  });
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok" });
  assert.equal(health.headers.get("access-control-allow-origin"), "http://localhost:3000");

  const betterAuthRoute = await fetch(`${baseUrl}/api/better-auth/get-session`);
  assert.equal(betterAuthRoute.status, 503);
  assert.deepEqual(await betterAuthRoute.json(), {
    error: "Database is unavailable. Configure MONGODB_URI and try again.",
  });

  if (!env.GOOGLE_CLIENT_ID) {
    const googleStart = await fetch(`${baseUrl}/api/auth/google/start`, {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
    });
    assert.equal(googleStart.status, 503);
    assert.deepEqual(await googleStart.json(), {
      error: "Google sign-in is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.",
    });
  }

  const rejectedOrigin = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: { origin: "https://untrusted.example" },
  });
  assert.equal(rejectedOrigin.status, 403);

  const logout = await fetch(`${baseUrl}/api/auth/logout`, { method: "POST" });
  assert.equal(logout.status, 204);
  const cookie = logout.headers.get("set-cookie") ?? "";
  assert.match(cookie, /lifedrop-session=;/);
  assert.match(cookie, /HttpOnly/i);
});

test("login attempts are rate-limited before database access", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/api/auth/login`;
  let lastStatus = 0;
  for (let attempt = 0; attempt < 11; attempt += 1) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "nobody@example.com", password: "not-a-real-password" }),
    });
    lastStatus = response.status;
  }
  assert.equal(lastStatus, 429);
});
