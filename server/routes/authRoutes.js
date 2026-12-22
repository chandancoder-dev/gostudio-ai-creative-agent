import { Router } from "express";
import {
  SESSION_COOKIE_NAME,
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSession,
  destroySessionFromRequest,
  getClientIp,
  getSessionCookieOptions,
  getSessionFromRequest,
  isAuthConfigured,
  recordFailedLogin,
  verifyEvaluatorCredentials,
} from "../services/authService.js";

const router = Router();

router.get("/me", (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.json({ authenticated: false, user: null });
  }
  return res.json({
    authenticated: true,
    user: { username: session.username },
  });
});

router.post("/login", async (req, res) => {
  if (!isAuthConfigured()) {
    console.error(
      "Auth configuration error: server authentication environment variables are not configured.",
    );
    return res.status(503).json({
      error:
        "Sign-in is temporarily unavailable. Please contact the administrator.",
    });
  }

  const ip = getClientIp(req);
  const rate = checkLoginRateLimit(ip);
  if (!rate.allowed) {
    res.set("Retry-After", String(rate.retryAfterSec));
    return res.status(429).json({
      error:
        "Too many sign-in attempts. Please wait a few minutes and try again.",
    });
  }

  const username =
    typeof req.body?.username === "string" ? req.body.username.trim() : "";
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";

  if (!username || !password) {
    return res.status(400).json({
      error: "Enter both username and password.",
    });
  }

  if (!(await verifyEvaluatorCredentials(username, password))) {
    recordFailedLogin(ip);
    return res.status(401).json({
      error: "Invalid username or password.",
    });
  }

  clearLoginRateLimit(ip);
  const { token } = createSession(username);
  res.cookie(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return res.json({
    authenticated: true,
    user: { username },
  });
});

router.post("/logout", (req, res) => {
  destroySessionFromRequest(req);
  const cookieOpts = getSessionCookieOptions();
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: cookieOpts.httpOnly,
    secure: cookieOpts.secure,
    sameSite: cookieOpts.sameSite,
    path: cookieOpts.path,
  });
  return res.json({ authenticated: false });
});

export default router;
