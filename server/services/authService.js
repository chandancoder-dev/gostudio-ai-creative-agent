import crypto from "node:crypto";
import bcrypt from "bcryptjs";

export const SESSION_COOKIE_NAME = "cf_session";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
const LOGIN_WINDOW_MS = 1000 * 60 * 15; // 15 minutes
const MAX_LOGIN_ATTEMPTS = 5;

const sessions = new Map();
const loginAttempts = new Map();

function getAuthConfig() {
  const username = process.env.EVALUATOR_USERNAME || "";
  const passwordHash = process.env.EVALUATOR_PASSWORD_HASH || "";
  const password = process.env.EVALUATOR_PASSWORD || "";
  const secret = process.env.SESSION_SECRET || "";
  return { username, passwordHash, password, secret };
}

export function isAuthConfigured() {
  const { username, passwordHash, password, secret } = getAuthConfig();
  return Boolean(username && (passwordHash || password) && secret);
}

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest();
}

export function safeEqual(a, b) {
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

function isBcryptHash(value) {
  return typeof value === "string" && /^\$2[aby]\$\d{2}\$/.test(value);
}

export async function hashPassword(plainText) {
  return bcrypt.hash(String(plainText), 10);
}

export async function verifyEvaluatorCredentials(username, password) {
  const config = getAuthConfig();
  if (!config.username || (!config.passwordHash && !config.password)) {
    return false;
  }
  if (typeof username !== "string" || typeof password !== "string") {
    return false;
  }
  const userMatch = safeEqual(username.trim(), config.username);
  if (!userMatch) return false;

  const targetHash = config.passwordHash || config.password;
  if (isBcryptHash(targetHash)) {
    return bcrypt.compare(password, targetHash);
  }
  return safeEqual(password, config.password);
}

function signSessionId(sessionId, secret) {
  return crypto
    .createHmac("sha256", secret)
    .update(sessionId)
    .digest("base64url");
}

function encodeSessionToken(sessionId, secret) {
  return `${sessionId}.${signSessionId(sessionId, secret)}`;
}

function decodeSessionToken(token, secret) {
  if (typeof token !== "string" || !secret) return null;
  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0) return null;
  const sessionId = token.slice(0, dotIndex);
  const signature = token.slice(dotIndex + 1);
  if (!sessionId || !signature) return null;
  const expected = signSessionId(sessionId, secret);
  if (!safeEqual(signature, expected)) return null;
  return sessionId;
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (typeof cookieHeader !== "string" || !cookieHeader) return cookies;
  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

export function createSession(username, ttlMs = SESSION_TTL_MS) {
  const { secret } = getAuthConfig();
  if (!secret) {
    throw new Error("SESSION_SECRET must be configured.");
  }
  const sessionId = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  const expiresAt = now + ttlMs;
  sessions.set(sessionId, { username, createdAt: now, expiresAt });
  return {
    token: encodeSessionToken(sessionId, secret),
    expiresAt,
  };
}

export function getSessionFromRequest(req) {
  const { secret } = getAuthConfig();
  if (!secret) return null;
  const cookies = parseCookies(req.headers?.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  const sessionId = decodeSessionToken(token, secret);
  if (!sessionId) return null;
  const session = sessions.get(sessionId);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(sessionId);
    return null;
  }
  return { sessionId, ...session };
}

export function destroySessionFromRequest(req) {
  const { secret } = getAuthConfig();
  if (!secret) return false;
  const cookies = parseCookies(req.headers?.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  const sessionId = decodeSessionToken(token, secret);
  if (!sessionId) return false;
  return sessions.delete(sessionId);
}

export function getSessionCookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  const sameSiteEnv = process.env.COOKIE_SAME_SITE?.toLowerCase();
  const sameSite =
    sameSiteEnv === "none" || sameSiteEnv === "lax" || sameSiteEnv === "strict"
      ? sameSiteEnv
      : isProd && process.env.CLIENT_ORIGIN
        ? "none"
        : "lax";
  return {
    httpOnly: true,
    secure: isProd || sameSite === "none",
    sameSite,
    path: "/",
    maxAge: SESSION_TTL_MS,
  };
}

export function getClientIp(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

export function checkLoginRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (now - entry.windowStart > LOGIN_WINDOW_MS) {
    loginAttempts.delete(ip);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    const retryAfterSec = Math.ceil(
      (LOGIN_WINDOW_MS - (now - entry.windowStart)) / 1000,
    );
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedLogin(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now - entry.windowStart > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { count: 1, windowStart: now });
    return;
  }
  entry.count += 1;
}

export function clearLoginRateLimit(ip) {
  loginAttempts.delete(ip);
}

export function requireAuth(req, res, next) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.status(401).json({
      error: "Authentication required. Please sign in to continue.",
    });
  }
  req.user = { username: session.username };
  return next();
}

export function validateOrigin(allowedOrigins) {
  const allowAll = !allowedOrigins || allowedOrigins.length === 0;
  return (req, res, next) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
      return next();
    }
    if (allowAll) return next();
    const originHeader = req.headers?.origin;
    const refererHeader = req.headers?.referer;
    let requestOrigin = "";
    if (typeof originHeader === "string" && originHeader) {
      requestOrigin = originHeader;
    } else if (typeof refererHeader === "string" && refererHeader) {
      try {
        requestOrigin = new URL(refererHeader).origin;
      } catch {
        requestOrigin = "";
      }
    }
    if (!requestOrigin && process.env.NODE_ENV !== "production") {
      return next();
    }
    if (!requestOrigin || !allowedOrigins.includes(requestOrigin)) {
      return res.status(403).json({
        error: "Request origin is not allowed.",
      });
    }
    return next();
  };
}

export function _clearAuthStoresForTest() {
  sessions.clear();
  loginAttempts.clear();
}
