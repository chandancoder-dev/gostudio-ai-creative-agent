import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { Redis } from "@upstash/redis";

export const SESSION_COOKIE_NAME = "cf_session";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
export const SESSION_TTL_SECONDS = Math.floor(SESSION_TTL_MS / 1000);
const LOGIN_WINDOW_MS = 1000 * 60 * 15; // 15 minutes
const LOGIN_WINDOW_SECONDS = Math.floor(LOGIN_WINDOW_MS / 1000);
const MAX_LOGIN_ATTEMPTS = 5;

const memorySessions = new Map();
const memoryLoginAttempts = new Map();

let cachedRedis = null;
let cachedRedisKey = "";
let testRedisOverride;

function isProductionRuntime() {
  return process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
}

function getRedisCredentials() {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  return { url: url.trim(), token: token.trim() };
}

export function isRedisConfigured() {
  if (testRedisOverride !== undefined) return Boolean(testRedisOverride);
  const { url, token } = getRedisCredentials();
  return Boolean(url && token);
}

function getRedisClient() {
  if (testRedisOverride !== undefined) return testRedisOverride;
  const { url, token } = getRedisCredentials();
  if (!url || !token) return null;
  const cacheKey = `${url}::${token}`;
  if (!cachedRedis || cachedRedisKey !== cacheKey) {
    cachedRedis = new Redis({ url, token });
    cachedRedisKey = cacheKey;
  }
  return cachedRedis;
}

export function isSessionStoreReady() {
  if (isRedisConfigured()) return true;
  return !isProductionRuntime();
}

function getAuthConfig() {
  const username = process.env.EVALUATOR_USERNAME || "";
  const passwordHash = process.env.EVALUATOR_PASSWORD_HASH || "";
  const password = process.env.EVALUATOR_PASSWORD || "";
  const secret = process.env.SESSION_SECRET || "";
  return { username, passwordHash, password, secret };
}

export function isAuthConfigured() {
  const { username, passwordHash, password, secret } = getAuthConfig();
  return Boolean(
    username && (passwordHash || password) && secret && isSessionStoreReady(),
  );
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

function sessionKey(sessionId) {
  return `cf:session:${sessionId}`;
}

function rateLimitKey(ip) {
  return `cf:ratelimit:login:${ip}`;
}

export async function createSession(username, ttlMs = SESSION_TTL_MS) {
  const { secret } = getAuthConfig();
  if (!secret) {
    throw new Error("SESSION_SECRET must be configured.");
  }
  const sessionId = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  const expiresAt = now + ttlMs;
  const payload = { username, createdAt: now, expiresAt };

  const redis = getRedisClient();
  if (redis) {
    const ttlSec = Math.max(1, Math.ceil(ttlMs / 1000));
    await redis.set(sessionKey(sessionId), JSON.stringify(payload), {
      ex: ttlSec,
    });
  } else {
    if (isProductionRuntime()) {
      throw new Error("Redis session store is required in production.");
    }
    memorySessions.set(sessionId, payload);
  }

  return {
    token: encodeSessionToken(sessionId, secret),
    expiresAt,
  };
}

export async function getSessionFromRequest(req) {
  const { secret } = getAuthConfig();
  if (!secret) return null;
  const cookies = parseCookies(req.headers?.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  const sessionId = decodeSessionToken(token, secret);
  if (!sessionId) return null;

  const redis = getRedisClient();
  let session = null;
  if (redis) {
    const raw = await redis.get(sessionKey(sessionId));
    if (!raw) return null;
    if (typeof raw === "string") {
      try {
        session = JSON.parse(raw);
      } catch {
        return null;
      }
    } else if (typeof raw === "object") {
      session = raw;
    }
  } else {
    if (isProductionRuntime()) return null;
    session = memorySessions.get(sessionId) ?? null;
  }

  if (!session || typeof session.username !== "string") return null;
  if (Date.now() > Number(session.expiresAt || 0)) {
    if (redis) {
      await redis.del(sessionKey(sessionId)).catch(() => {});
    } else {
      memorySessions.delete(sessionId);
    }
    return null;
  }
  return { sessionId, ...session };
}

export async function destroySessionFromRequest(req) {
  const { secret } = getAuthConfig();
  if (!secret) return false;
  const cookies = parseCookies(req.headers?.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  const sessionId = decodeSessionToken(token, secret);
  if (!sessionId) return false;

  const redis = getRedisClient();
  if (redis) {
    const deleted = await redis.del(sessionKey(sessionId));
    return Number(deleted) > 0;
  }
  if (isProductionRuntime()) return false;
  return memorySessions.delete(sessionId);
}

export function getSessionCookieOptions() {
  const isProd = isProductionRuntime();
  const sameSiteEnv = process.env.COOKIE_SAME_SITE?.toLowerCase();
  const sameSite =
    sameSiteEnv === "none" || sameSiteEnv === "lax" || sameSiteEnv === "strict"
      ? sameSiteEnv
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

export async function checkLoginRateLimit(ip) {
  const redis = getRedisClient();
  if (redis) {
    const key = rateLimitKey(ip);
    const count = Number((await redis.get(key)) || 0);
    if (count >= MAX_LOGIN_ATTEMPTS) {
      const ttl = Number(await redis.ttl(key));
      return {
        allowed: false,
        retryAfterSec: ttl > 0 ? ttl : LOGIN_WINDOW_SECONDS,
      };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  if (isProductionRuntime()) {
    throw new Error("Redis rate-limit store is required in production.");
  }

  const now = Date.now();
  const entry = memoryLoginAttempts.get(ip);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (now - entry.windowStart > LOGIN_WINDOW_MS) {
    memoryLoginAttempts.delete(ip);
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

export async function recordFailedLogin(ip) {
  const redis = getRedisClient();
  if (redis) {
    const key = rateLimitKey(ip);
    const count = await redis.incr(key);
    if (Number(count) === 1) {
      await redis.expire(key, LOGIN_WINDOW_SECONDS);
    }
    return;
  }

  if (isProductionRuntime()) return;

  const now = Date.now();
  const entry = memoryLoginAttempts.get(ip);
  if (!entry || now - entry.windowStart > LOGIN_WINDOW_MS) {
    memoryLoginAttempts.set(ip, { count: 1, windowStart: now });
    return;
  }
  entry.count += 1;
}

export async function clearLoginRateLimit(ip) {
  const redis = getRedisClient();
  if (redis) {
    await redis.del(rateLimitKey(ip));
    return;
  }
  memoryLoginAttempts.delete(ip);
}

export async function requireAuth(req, res, next) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({
        error: "Authentication required. Please sign in to continue.",
      });
    }
    req.user = { username: session.username };
    return next();
  } catch (error) {
    console.error("Session verification error:", error);
    return res.status(401).json({
      error: "Authentication required. Please sign in to continue.",
    });
  }
}

export function validateOrigin(allowedOrigins) {
  const list = Array.isArray(allowedOrigins) ? allowedOrigins : [];
  return (req, res, next) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
      return next();
    }
    if (list.length === 0) {
      if (isProductionRuntime()) {
        return res.status(403).json({
          error: "Request origin is not allowed.",
        });
      }
      return next();
    }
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
    if (!requestOrigin && !isProductionRuntime()) {
      return next();
    }
    if (!requestOrigin || !list.includes(requestOrigin)) {
      return res.status(403).json({
        error: "Request origin is not allowed.",
      });
    }
    return next();
  };
}

export function _setRedisClientForTest(client) {
  testRedisOverride = client;
}

export function _clearAuthStoresForTest() {
  memorySessions.clear();
  memoryLoginAttempts.clear();
  testRedisOverride = undefined;
}
