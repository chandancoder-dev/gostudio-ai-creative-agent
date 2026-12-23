import test from "node:test";
import assert from "node:assert/strict";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  _clearAuthStoresForTest,
  _setRedisClientForTest,
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSession,
  destroySessionFromRequest,
  getSessionCookieOptions,
  getSessionFromRequest,
  isAuthConfigured,
  isRedisConfigured,
  isSessionStoreReady,
  hashPassword,
  recordFailedLogin,
  requireAuth,
  validateOrigin,
  verifyEvaluatorCredentials,
} from "../services/authService.js";

async function withEnv(vars, run) {
  const previous = {};
  for (const [k, v] of Object.entries(vars)) {
    previous[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return await run();
  } finally {
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

function createMockRedis(sharedStore = new Map()) {
  return {
    async set(key, value, opts = {}) {
      const expiresAt = opts.ex ? Date.now() + opts.ex * 1000 : Infinity;
      sharedStore.set(key, { value, expiresAt });
      return "OK";
    },
    async get(key) {
      const entry = sharedStore.get(key);
      if (!entry) return null;
      if (Date.now() > entry.expiresAt) {
        sharedStore.delete(key);
        return null;
      }
      return entry.value;
    },
    async del(key) {
      return sharedStore.delete(key) ? 1 : 0;
    },
    async incr(key) {
      const existing = await this.get(key);
      const next = Number(existing || 0) + 1;
      const prev = sharedStore.get(key);
      sharedStore.set(key, {
        value: next,
        expiresAt: prev?.expiresAt ?? Infinity,
      });
      return next;
    },
    async expire(key, seconds) {
      const entry = sharedStore.get(key);
      if (!entry) return 0;
      entry.expiresAt = Date.now() + seconds * 1000;
      return 1;
    },
    async ttl(key) {
      const entry = sharedStore.get(key);
      if (!entry || entry.expiresAt === Infinity) return -1;
      const remaining = Math.ceil((entry.expiresAt - Date.now()) / 1000);
      return remaining > 0 ? remaining : -2;
    },
  };
}

test("verifyEvaluatorCredentials validates bcrypt hash and plaintext safely", async () => {
  const bcryptHash = await hashPassword("SuperSecretPassword!23");

  await withEnv(
    {
      EVALUATOR_USERNAME: "gostudio-eval",
      EVALUATOR_PASSWORD_HASH: bcryptHash,
      EVALUATOR_PASSWORD: undefined,
      SESSION_SECRET: "test-session-secret-0123456789abcdef",
    },
    async () => {
      assert.equal(
        await verifyEvaluatorCredentials(
          "gostudio-eval",
          "SuperSecretPassword!23",
        ),
        true,
      );
      assert.equal(
        await verifyEvaluatorCredentials(
          "wrong-user",
          "SuperSecretPassword!23",
        ),
        false,
      );
      assert.equal(
        await verifyEvaluatorCredentials("gostudio-eval", "wrong"),
        false,
      );
      assert.equal(await verifyEvaluatorCredentials("", ""), false);
    },
  );

  await withEnv(
    {
      EVALUATOR_USERNAME: "gostudio-eval",
      EVALUATOR_PASSWORD_HASH: undefined,
      EVALUATOR_PASSWORD: "PlainLocalPassword",
      SESSION_SECRET: "test-session-secret-0123456789abcdef",
    },
    async () => {
      assert.equal(
        await verifyEvaluatorCredentials("gostudio-eval", "PlainLocalPassword"),
        true,
      );
      assert.equal(
        await verifyEvaluatorCredentials("gostudio-eval", "wrong"),
        false,
      );
    },
  );
});

test("Redis session creation, cross-instance retrieval, expiry, and logout revocation", async () => {
  _clearAuthStoresForTest();
  const sharedStore = new Map();
  const instanceA = createMockRedis(sharedStore);
  const instanceB = createMockRedis(sharedStore);

  await withEnv(
    {
      NODE_ENV: "production",
      VERCEL: "1",
      EVALUATOR_USERNAME: "eval",
      EVALUATOR_PASSWORD_HASH: await hashPassword("pw"),
      SESSION_SECRET: "test-session-secret-0123456789abcdef",
    },
    async () => {
      _setRedisClientForTest(instanceA);
      assert.equal(isAuthConfigured(), true);
      const { token } = await createSession("eval");
      assert.equal(sharedStore.size, 1);
      const [storedKey, storedEntry] = [...sharedStore.entries()][0];
      assert.match(storedKey, /^cf:session:/);
      assert.ok(storedEntry.expiresAt - Date.now() <= SESSION_TTL_SECONDS * 1000 + 500);

      // Retrieve from an independent serverless instance sharing the same Redis
      _setRedisClientForTest(instanceB);
      const validReq = {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` },
      };
      const session = await getSessionFromRequest(validReq);
      assert.equal(session?.username, "eval");

      // Tampered token rejected
      const tamperedReq = {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}tamper` },
      };
      assert.equal(await getSessionFromRequest(tamperedReq), null);

      // Logout revokes session across instances
      assert.equal(await destroySessionFromRequest(validReq), true);
      _setRedisClientForTest(instanceA);
      assert.equal(await getSessionFromRequest(validReq), null);

      // Expired session returns null
      const expired = await createSession("eval", -10);
      const expiredReq = {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(expired.token)}`,
        },
      };
      assert.equal(await getSessionFromRequest(expiredReq), null);
    },
  );
  _clearAuthStoresForTest();
});

test("distributed login rate limiting across instances with Redis", async () => {
  _clearAuthStoresForTest();
  const sharedStore = new Map();
  const instanceA = createMockRedis(sharedStore);
  const instanceB = createMockRedis(sharedStore);
  const ip = "203.0.113.10";

  await withEnv({ NODE_ENV: "production", VERCEL: "1" }, async () => {
    _setRedisClientForTest(instanceA);
    for (let i = 0; i < 5; i += 1) {
      assert.equal((await checkLoginRateLimit(ip)).allowed, true);
      await recordFailedLogin(ip);
    }

    // Checked from a second serverless instance
    _setRedisClientForTest(instanceB);
    const blocked = await checkLoginRateLimit(ip);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec > 0);

    await clearLoginRateLimit(ip);
    assert.equal((await checkLoginRateLimit(ip)).allowed, true);
  });
  _clearAuthStoresForTest();
});

test("missing Redis configuration fails safely in production", async () => {
  _clearAuthStoresForTest();
  await withEnv(
    {
      NODE_ENV: "production",
      VERCEL: "1",
      UPSTASH_REDIS_REST_URL: undefined,
      UPSTASH_REDIS_REST_TOKEN: undefined,
      KV_REST_API_URL: undefined,
      KV_REST_API_TOKEN: undefined,
      EVALUATOR_USERNAME: "eval",
      EVALUATOR_PASSWORD_HASH: await hashPassword("pw"),
      SESSION_SECRET: "test-session-secret-0123456789abcdef",
    },
    async () => {
      assert.equal(isRedisConfigured(), false);
      assert.equal(isSessionStoreReady(), false);
      assert.equal(isAuthConfigured(), false);
      await assert.rejects(() => createSession("eval"), /Redis session store/);
    },
  );

  // Supports Vercel Marketplace KV_REST_API_* variables too
  await withEnv(
    {
      NODE_ENV: "production",
      KV_REST_API_URL: "https://example.upstash.io",
      KV_REST_API_TOKEN: "token",
    },
    () => {
      assert.equal(isRedisConfigured(), true);
    },
  );
  _clearAuthStoresForTest();
});

test("production cookie settings enforce HttpOnly, Secure, and SameSite=Lax for same-origin proxy", async () => {
  await withEnv(
    {
      NODE_ENV: "production",
      VERCEL: "1",
      CLIENT_ORIGIN: "https://creativeflow.example.com",
      COOKIE_SAME_SITE: undefined,
    },
    () => {
      const opts = getSessionCookieOptions();
      assert.equal(opts.httpOnly, true);
      assert.equal(opts.secure, true);
      assert.equal(opts.sameSite, "lax");
    },
  );
  await withEnv(
    {
      NODE_ENV: "development",
      VERCEL: undefined,
      CLIENT_ORIGIN: undefined,
      COOKIE_SAME_SITE: undefined,
    },
    () => {
      const opts = getSessionCookieOptions();
      assert.equal(opts.httpOnly, true);
      assert.equal(opts.secure, false);
      assert.equal(opts.sameSite, "lax");
    },
  );
});

test("requireAuth returns 401 when unauthenticated and allows valid sessions", async () => {
  _clearAuthStoresForTest();
  await withEnv(
    {
      NODE_ENV: "development",
      VERCEL: undefined,
      SESSION_SECRET: "test-session-secret-0123456789abcdef",
    },
    async () => {
      let statusCode = 0;
      let body = null;
      const res = {
        status(code) {
          statusCode = code;
          return this;
        },
        json(payload) {
          body = payload;
          return this;
        },
      };
      let nextCalled = false;
      await requireAuth({ headers: {} }, res, () => {
        nextCalled = true;
      });
      assert.equal(statusCode, 401);
      assert.equal(nextCalled, false);
      assert.match(body.error, /Authentication required/);

      const { token } = await createSession("eval");
      const req = {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` },
      };
      await requireAuth(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
      assert.equal(req.user.username, "eval");
    },
  );
  _clearAuthStoresForTest();
});

test("validateOrigin rejects disallowed origins on state-changing methods", () => {
  const middleware = validateOrigin(["https://app.example.com"]);
  let statusCode = 0;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json() {
      return this;
    },
  };
  let nextCalled = false;
  middleware(
    { method: "POST", headers: { origin: "https://evil.example.com" } },
    res,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(statusCode, 403);
  assert.equal(nextCalled, false);

  middleware(
    { method: "POST", headers: { origin: "https://app.example.com" } },
    res,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(nextCalled, true);
});

test("Vercel Express entry point exports app without listening and blocks unauthenticated API", async () => {
  await withEnv({ DISABLE_AUTO_LISTEN: "1" }, async () => {
    const mod = await import("../server.js");
    const app = mod.default;
    assert.equal(typeof app, "function");

    const srv = app.listen(0);
    try {
      const addr = srv.address();
      const base = `http://127.0.0.1:${addr.port}/api`;
      const health = await fetch(`${base}/health`);
      assert.equal(health.status, 200);
      const models = await fetch(`${base}/models`);
      assert.equal(models.status, 401);
    } finally {
      srv.close();
    }
  });
});
