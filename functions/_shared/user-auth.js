const COOKIE_NAME = "__Host-veltron_user";
const SESSION_SECONDS = 7 * 24 * 60 * 60;
export const PASSWORD_ITERATIONS = 600000;
const encoder = new TextEncoder();

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function sha256(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

async function hmacHex(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(value))
  );
  return Array.from(signature, byte => byte.toString(16).padStart(2, "0")).join("");
}

export function isSameOriginRequest(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function getUserSessionCookie(request) {
  for (const item of (request.headers.get("Cookie") || "").split(";")) {
    const index = item.indexOf("=");
    if (index < 0) continue;
    if (item.slice(0, index).trim() === COOKIE_NAME) {
      return item.slice(index + 1).trim();
    }
  }
  return "";
}

export function userSessionCookie(token) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
}

export function clearUserSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function isUserAuthConfigured(env) {
  return !!(
    env.DB &&
    typeof env.PUBLIC_AUTH_SECRET === "string" &&
    env.PUBLIC_AUTH_SECRET.length >= 32
  );
}

export async function hashPassword(password, saltBytes, iterations = PASSWORD_ITERATIONS) {
  const safeIterations = Number.isSafeInteger(iterations) &&
    iterations >= PASSWORD_ITERATIONS &&
    iterations <= 1000000
    ? iterations
    : PASSWORD_ITERATIONS;
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: safeIterations,
      hash: "SHA-256"
    },
    material,
    256
  );
  return new Uint8Array(bits);
}

export async function verifyPassword(password, saltBase64, storedHashBase64, iterations) {
  const salt = fromBase64Url(saltBase64);
  const expected = fromBase64Url(storedHashBase64);
  const actual = await hashPassword(password, salt, iterations);
  if (actual.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < actual.length; index += 1) {
    difference |= actual[index] ^ expected[index];
  }
  return difference === 0;
}

export async function createPasswordRecord(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await hashPassword(password, salt, PASSWORD_ITERATIONS);
  return {
    passwordHash: toBase64Url(hash),
    passwordSalt: toBase64Url(salt),
    passwordIterations: PASSWORD_ITERATIONS
  };
}

export async function consumeAuthRateLimit(db, secret, request, action, maxAttempts, windowSeconds) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown-client";
  const keyHash = await hmacHex(secret, `${action}|${ip}`);
  const now = Math.floor(Date.now() / 1000);
  const windowStartCutoff = now - windowSeconds;

  await db.prepare(`
    INSERT INTO public_user_auth_limits
      (key_hash, window_started_at, attempts, blocked_until)
    VALUES (?, ?, 1, 0)
    ON CONFLICT(key_hash) DO UPDATE SET
      attempts = CASE
        WHEN public_user_auth_limits.window_started_at <= ? THEN 1
        ELSE public_user_auth_limits.attempts + 1
      END,
      window_started_at = CASE
        WHEN public_user_auth_limits.window_started_at <= ? THEN excluded.window_started_at
        ELSE public_user_auth_limits.window_started_at
      END,
      blocked_until = CASE
        WHEN public_user_auth_limits.window_started_at <= ? THEN 0
        WHEN public_user_auth_limits.attempts + 1 >= ? THEN ?
        ELSE public_user_auth_limits.blocked_until
      END
  `).bind(
    keyHash,
    now,
    windowStartCutoff,
    windowStartCutoff,
    windowStartCutoff,
    maxAttempts,
    now + windowSeconds
  ).run();

  const row = await db.prepare(
    "SELECT attempts, blocked_until FROM public_user_auth_limits WHERE key_hash = ?"
  ).bind(keyHash).first();

  return {
    allowed: Number(row?.blocked_until || 0) <= now,
    keyHash
  };
}

export async function clearAuthRateLimit(db, keyHash) {
  if (!keyHash) return;
  await db.prepare("DELETE FROM public_user_auth_limits WHERE key_hash = ?")
    .bind(keyHash)
    .run();
}

export async function createUserSession(db, userId) {
  const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = toBase64Url(await sha256(token));
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + SESSION_SECONDS * 1000).toISOString();

  await db.batch([
    db.prepare(
      "INSERT INTO public_user_sessions (token_hash, user_id, created_at, last_seen_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, ?, NULL)"
    ).bind(tokenHash, userId, nowIso, nowIso, expiresAt),
    db.prepare(
      "INSERT INTO public_user_login_events (id, user_id, session_id, event_type, created_at) VALUES (?, ?, ?, 'login', ?)"
    ).bind(crypto.randomUUID(), userId, tokenHash, nowIso)
  ]);

  return token;
}

export async function getPublicUserSession(request, env) {
  const token = getUserSessionCookie(request);
  if (!token) return null;
  if (!isUserAuthConfigured(env)) throw new Error("Public user authentication is not configured.");

  const tokenHash = toBase64Url(await sha256(token));
  const now = new Date().toISOString();
  const row = await env.DB.prepare(`
    SELECT
      s.token_hash,
      s.last_seen_at,
      u.id,
      u.full_name,
      u.username,
      u.email,
      u.created_at,
      u.status
    FROM public_user_sessions AS s
    INNER JOIN public_users AS u ON u.id = s.user_id
    WHERE s.token_hash = ?
      AND s.revoked_at IS NULL
      AND s.expires_at > ?
      AND u.status = 'active'
    LIMIT 1
  `).bind(tokenHash, now).first();

  if (!row) return null;

  const lastSeen = Date.parse(row.last_seen_at || "");
  if (!Number.isFinite(lastSeen) || Date.now() - lastSeen >= 5 * 60 * 1000) {
    await env.DB.prepare(
      "UPDATE public_user_sessions SET last_seen_at = ? WHERE token_hash = ? AND revoked_at IS NULL"
    ).bind(now, tokenHash).run();
  }

  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    email: row.email,
    createdAt: row.created_at,
    sessionId: row.token_hash
  };
}

export async function revokeUserSession(request, env) {
  const token = getUserSessionCookie(request);
  if (!token) return;
  const tokenHash = toBase64Url(await sha256(token));
  await env.DB.prepare(
    "UPDATE public_user_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL"
  ).bind(new Date().toISOString(), tokenHash).run();
}
