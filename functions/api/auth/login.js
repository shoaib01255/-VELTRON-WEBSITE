import {
  clearAuthRateLimit,
  consumeAuthRateLimit,
  createUserSession,
  hashPassword,
  isSameOriginRequest,
  isUserAuthConfigured,
  userSessionCookie,
  verifyPassword
} from "../../_shared/user-auth.js";

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers
  }
});

export async function onRequestPost({ request, env }) {
  if (!isSameOriginRequest(request)) return json({ error: "Request origin not allowed." }, 403);
  if (!isUserAuthConfigured(env)) return json({ error: "Login is not configured yet." }, 503);

  let raw;
  try { raw = await request.text(); } catch { return json({ error: "Invalid request." }, 400); }
  if (new TextEncoder().encode(raw).byteLength > 4096) {
    return json({ error: "Request too large." }, 413);
  }

  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "Invalid JSON." }, 400); }

  const identity = typeof body.identity === "string" ? body.identity.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!identity || identity.length > 254 || !password || password.length > 128) {
    return json({ error: "Invalid username/email or password." }, 400);
  }

  let rate;
  try {
    rate = await consumeAuthRateLimit(
      env.DB, env.PUBLIC_AUTH_SECRET, request, "login", 10, 15 * 60
    );
  } catch {
    return json({ error: "Login protection is temporarily unavailable." }, 503);
  }
  if (!rate.allowed) return json({ error: "Too many sign-in attempts. Try again in 15 minutes." }, 429);

  let user;
  try {
    user = await env.DB.prepare(`
      SELECT id, password_hash, password_salt, password_iterations, status
      FROM public_users
      WHERE username = ? OR email = ?
      LIMIT 1
    `).bind(identity, identity).first();
  } catch {
    return json({ error: "Account service is temporarily unavailable." }, 503);
  }

  let passwordMatches = false;
  try {
    if (user) {
      passwordMatches = await verifyPassword(
        password,
        user.password_salt,
        user.password_hash,
        Number(user.password_iterations)
      );
    } else {
      // Perform a comparable KDF operation so missing accounts are not a cheap timing oracle.
      await hashPassword(password, new Uint8Array(16).fill(42), 600000);
    }
  } catch {
    return json({ error: "Could not verify credentials. Please try again." }, 503);
  }

  if (!user || user.status !== "active" || !passwordMatches) {
    return json({ error: "Invalid username/email or password." }, 401);
  }

  try {
    const token = await createUserSession(env.DB, user.id);
    await clearAuthRateLimit(env.DB, rate.keyHash);
    return json({ ok: true }, 200, { "Set-Cookie": userSessionCookie(token) });
  } catch {
    return json({ error: "Could not create a secure session. Please try again." }, 503);
  }
}

export async function onRequest() {
  return json({ error: "Method not allowed." }, 405);
}
