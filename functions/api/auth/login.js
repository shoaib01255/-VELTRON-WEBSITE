import { verifyPassword } from "../../_shared/password.js";

const SESSION_COOKIE = "__Host-veltron_session";
const SESSION_DURATION = 20 * 60;
const LOGIN_WINDOW = 15 * 60;
const MAX_ATTEMPTS = 5;

function jsonResponse(data, status = 200, cookie = null) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  };

  if (cookie) {
    headers["Set-Cookie"] = cookie;
  }

  return new Response(JSON.stringify(data), {
    status,
    headers
  });
}

function errorResponse(code, message, status) {
  return jsonResponse({ ok: false, code, message }, status);
}

function toBase64Url(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function hashToken(token) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );

  return toBase64Url(new Uint8Array(digest));
}

async function createAttemptKey(ip, identifier) {
  const value = `${ip}\0${identifier.toLowerCase()}`;

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );

  return toBase64Url(new Uint8Array(digest));
}

async function recordFailedAttempt(db, attemptKey, now) {
  const current = await db
    .prepare(`
      SELECT attempts, window_started_at
      FROM public_login_attempts
      WHERE attempt_key = ?
      LIMIT 1
    `)
    .bind(attemptKey)
    .first();

  const withinWindow =
    current &&
    now - current.window_started_at < LOGIN_WINDOW;

  const attempts = withinWindow
    ? current.attempts + 1
    : 1;

  const windowStartedAt = withinWindow
    ? current.window_started_at
    : now;

  const blockedUntil = attempts >= MAX_ATTEMPTS
    ? now + LOGIN_WINDOW
    : 0;

  await db
    .prepare(`
      INSERT INTO public_login_attempts (
        attempt_key,
        attempts,
        window_started_at,
        blocked_until
      )
      VALUES (?, ?, ?, ?)
      ON CONFLICT(attempt_key) DO UPDATE SET
        attempts = excluded.attempts,
        window_started_at = excluded.window_started_at,
        blocked_until = excluded.blocked_until
    `)
    .bind(
      attemptKey,
      attempts,
      windowStartedAt,
      blockedUntil
    )
    .run();

  return blockedUntil > now;
}

export async function onRequestPost({ request, env }) {
  try {
    // Configuration checks
    if (
      !env.DB ||
      typeof env.PASSWORD_PEPPER !== "string" ||
      new TextEncoder().encode(env.PASSWORD_PEPPER).length < 32
    ) {
      return errorResponse(
        "SERVICE_UNAVAILABLE",
        "Login service is not configured.",
        503
      );
    }

    // Same-origin protection
    const expectedOrigin = new URL(request.url).origin;
    const origin = request.headers.get("Origin");
    const fetchSite = request.headers.get("Sec-Fetch-Site");

    if (
      (origin && origin !== expectedOrigin) ||
      fetchSite === "cross-site"
    ) {
      return errorResponse(
        "INVALID_ORIGIN",
        "Request origin is not allowed.",
        403
      );
    }

    // JSON validation
    const contentType = request.headers.get("Content-Type") || "";

    if (!contentType.toLowerCase().startsWith("application/json")) {
      return errorResponse(
        "INVALID_CONTENT_TYPE",
        "JSON content is required.",
        415
      );
    }

    const rawBody = await request.text();

    if (new TextEncoder().encode(rawBody).length > 8192) {
      return errorResponse(
        "REQUEST_TOO_LARGE",
        "Request is too large.",
        413
      );
    }

    let data;

    try {
      data = JSON.parse(rawBody);
    } catch {
      return errorResponse(
        "INVALID_JSON",
        "Invalid JSON request.",
        400
      );
    }

    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      typeof data.identifier !== "string" ||
      typeof data.password !== "string"
    ) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Username/email and password are required.",
        400
      );
    }

    const identifier = data.identifier.trim().toLowerCase();
    const password = data.password;

    if (
      identifier.length < 3 ||
      identifier.length > 254 ||
      /[\u0000-\u001F\u007F]/u.test(identifier)
    ) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Enter a valid username or email.",
        400
      );
    }

    const passwordBytes =
      new TextEncoder().encode(password).length;

    if (!password || passwordBytes > 1024) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Invalid login information.",
        400
      );
    }

    // Rate limiting key
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";

    const attemptKey = await createAttemptKey(
      ip,
      identifier
    );

    const now = Math.floor(Date.now() / 1000);

    // Check temporary login block
    const attempt = await env.DB
      .prepare(`
        SELECT blocked_until
        FROM public_login_attempts
        WHERE attempt_key = ?
        LIMIT 1
      `)
      .bind(attemptKey)
      .first();

    if (attempt && attempt.blocked_until > now) {
      return errorResponse(
        "RATE_LIMITED",
        "Too many login attempts. Please try again later.",
        429
      );
    }

    // Find account by username OR email
    let user;

    if (identifier.includes("@")) {
      user = await env.DB
        .prepare(`
         SELECT
  id,
  full_name,
  password_hash,
  status,
  notification_consent
FROM public_users
          WHERE email = ? COLLATE NOCASE
          LIMIT 1
        `)
        .bind(identifier)
        .first();
    } else {
      user = await env.DB
        .prepare(`
         SELECT
  id,
  full_name,
  password_hash,
  status,
  notification_consent
FROM public_users
          WHERE username = ? COLLATE NOCASE
          LIMIT 1
        `)
        .bind(identifier)
        .first();
    }

    // Check password
    let passwordValid = false;

    if (user && user.status === "active") {
      passwordValid = await verifyPassword(
        password,
        user.password_hash,
        env.PASSWORD_PEPPER
      );
    }

    // Generic error prevents account enumeration
    if (!user || user.status !== "active" || !passwordValid) {
      const blocked = await recordFailedAttempt(
        env.DB,
        attemptKey,
        now
      );

      if (blocked) {
        return errorResponse(
          "RATE_LIMITED",
          "Too many login attempts. Please try again later.",
          429
        );
      }

      return errorResponse(
        "INVALID_CREDENTIALS",
        "Username/email or password is incorrect.",
        401
      );
    }

    // Create a cryptographically random session token
    const tokenBytes = crypto.getRandomValues(
      new Uint8Array(32)
    );

    const sessionToken = toBase64Url(tokenBytes);
    const tokenHash = await hashToken(sessionToken);

    const sessionId = crypto.randomUUID();
    const activityId = crypto.randomUUID();

    const createdAt = new Date().toISOString();

    const expiresAt = new Date(
      (now + SESSION_DURATION) * 1000
    ).toISOString();

    // Store only the hash of the session token
    const insertSession = env.DB
      .prepare(`
        INSERT INTO public_sessions (
          id,
          user_id,
          token_hash,
          created_at,
          expires_at,
          revoked_at
        )
        VALUES (?, ?, ?, ?, ?, NULL)
      `)
      .bind(
        sessionId,
        user.id,
        tokenHash,
        createdAt,
        expiresAt
      );

    // Save login history
    const insertActivity = env.DB
      .prepare(`
        INSERT INTO public_user_activity (
          id,
          user_id,
          event_type,
          created_at
        )
        VALUES (?, ?, 'login', ?)
      `)
      .bind(
        activityId,
        user.id,
        createdAt
      );

    // Both writes commit together
    await env.DB.batch([
      insertSession,
      insertActivity
    ]);

    // Clear failed attempts after successful login
    await env.DB
      .prepare(`
        DELETE FROM public_login_attempts
        WHERE attempt_key = ?
      `)
      .bind(attemptKey)
      .run();

    // Secure, HttpOnly session cookie
    const cookie = [
      `${SESSION_COOKIE}=${sessionToken}`,
      "Path=/",
      "HttpOnly",
      "Secure",
      "SameSite=Lax",
      `Max-Age=${SESSION_DURATION}`
    ].join("; ");

return jsonResponse({
  ok: true,
  message: "Login successful.",
  notificationConsent:
    user.notification_consent === 1
}, 200, cookie);

  } catch (error) {
    console.error("Login API error:", error);

    return errorResponse(
      "LOGIN_FAILED",
      "Login could not be completed. Please try again.",
      500
    );
  }
}
