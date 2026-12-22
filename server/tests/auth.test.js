import test from "node:test";
import assert from "node:assert/strict";
import {
  SESSION_COOKIE_NAME,
  _clearAuthStoresForTest,
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSession,
  destroySessionFromRequest,
  getSessionCookieOptions,
  getSessionFromRequest,
  hashPassword,
  recordFailedLogin,
  requireAuth,
  validateOrigin,
  verifyEvaluatorCredentials,
} from "../services/authService.js";

function withEnv(vars, run) {
  const previous = {};
  for (const [k, v] of Object.entries(vars)) {
    previous[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return run();
  } finally {
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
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

test("session lifecycle: create, verify, tamper reject, expire, and destroy", () => {
  _clearAuthStoresForTest();
  withEnv(
    {
      EVALUATOR_USERNAME: "eval",
      EVALUATOR_PASSWORD: "pw",
      SESSION_SECRET: "test-session-secret-0123456789abcdef",
    },
    () => {
      const { token } = createSession("eval", 5000);
      const validReq = {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` },
      };
      const session = getSessionFromRequest(validReq);
      assert.equal(session?.username, "eval");

      const tamperedReq = {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}tamper` },
      };
      assert.equal(getSessionFromRequest(tamperedReq), null);

      assert.equal(destroySessionFromRequest(validReq), true);
      assert.equal(getSessionFromRequest(validReq), null);

      const expired = createSession("eval", -10);
      const expiredReq = {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(expired.token)}`,
        },
      };
      assert.equal(getSessionFromRequest(expiredReq), null);
    },
  );
});

test("rate limiting blocks after 5 failed attempts and clears on success", () => {
  _clearAuthStoresForTest();
  const ip = "203.0.113.10";
  for (let i = 0; i < 5; i += 1) {
    assert.equal(checkLoginRateLimit(ip).allowed, true);
    recordFailedLogin(ip);
  }
  const blocked = checkLoginRateLimit(ip);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 0);

  clearLoginRateLimit(ip);
  assert.equal(checkLoginRateLimit(ip).allowed, true);
});

test("production cookie settings enforce HttpOnly, Secure, and SameSite", () => {
  withEnv(
    {
      NODE_ENV: "production",
      CLIENT_ORIGIN: "https://creativeflow.example.com",
      COOKIE_SAME_SITE: undefined,
    },
    () => {
      const opts = getSessionCookieOptions();
      assert.equal(opts.httpOnly, true);
      assert.equal(opts.secure, true);
      assert.equal(opts.sameSite, "none");
    },
  );
  withEnv(
    {
      NODE_ENV: "development",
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

test("requireAuth returns 401 when unauthenticated and allows valid sessions", () => {
  _clearAuthStoresForTest();
  withEnv(
    {
      SESSION_SECRET: "test-session-secret-0123456789abcdef",
    },
    () => {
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
      requireAuth({ headers: {} }, res, () => {
        nextCalled = true;
      });
      assert.equal(statusCode, 401);
      assert.equal(nextCalled, false);
      assert.match(body.error, /Authentication required/);

      const { token } = createSession("eval");
      const req = {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` },
      };
      requireAuth(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true);
      assert.equal(req.user.username, "eval");
    },
  );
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
