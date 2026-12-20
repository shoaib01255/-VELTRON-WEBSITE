import {
  consumeAuthRateLimit,
  createPasswordRecord,
  isSameOriginRequest,
  isUserAuthConfigured
} from "../../_shared/user-auth.js";

const TERMS_VERSION = "2026-12-20-v1";
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
});

async function readBody(request) {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 8192) throw new Error("Request too large.");
  try { return JSON.parse(raw); } catch { throw new Error("Invalid JSON."); }
}

export async function onRequestPost({ request, env }) {
  if (!isSameOriginRequest(request)) return json({ error: "Request origin not allowed." }, 403);
  if (!isUserAuthConfigured(env)) return json({ error: "Registration is not configured yet." }, 503);

  let body;
  try { body = await readBody(request); }
  catch (error) { return json({ error: error.message }, 400); }

  const fullName = typeof body.fullName === "string"
    ? body.fullName.trim().replace(/\s+/g, " ")
    : "";
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";

  if (fullName.length < 2 || fullName.length > 100) {
    return json({ error: "Full name must be 2–100 characters." }, 400);
  }
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return json({ error: "Username must be 3–32 characters and use letters, numbers, dot, underscore or hyphen." }, 400);
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "Enter a valid email address." }, 400);
  }
  if (password.length < 12 || password.length > 128 || new TextEncoder().encode(password).length > 256) {
    return json({ error: "Password must be 12–128 characters." }, 400);
  }
  if (password !== confirmPassword) return json({ error: "The passwords do not match." }, 400);
  if (body.termsAccepted !== true) {
    return json({ error: "You must accept the Terms of Use and Privacy Policy." }, 400);
  }

  let rate;
  try {
    rate = await consumeAuthRateLimit(
      env.DB, env.PUBLIC_AUTH_SECRET, request, "register", 6, 60 * 60
    );
  } catch {
    return json({ error: "Registration protection is temporarily unavailable." }, 503);
  }
  if (!rate.allowed) return json({ error: "Too many registration attempts. Try again later." }, 429);

  // A username must not collide with another account's email (or vice versa),
  // because either value is accepted as a login identifier.
  try {
    const collision = await env.DB.prepare(`
      SELECT id
      FROM public_users
      WHERE username IN (?, ?) OR email IN (?, ?)
      LIMIT 1
    `).bind(username, email, username, email).first();
    if (collision) {
      return json({ error: "That username or email address is already in use." }, 409);
    }
  } catch {
    return json({ error: "Could not check account availability. Please try again." }, 503);
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  let passwordRecord;
  try {
    passwordRecord = await createPasswordRecord(password);
  } catch {
    return json({ error: "Could not secure the password. Please try again." }, 503);
  }

  try {
    await env.DB.prepare(`
      INSERT INTO public_users (
        id, full_name, username, email, password_hash, password_salt,
        password_iterations, terms_version, consent_at, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `).bind(
      id,
      fullName,
      username,
      email,
      passwordRecord.passwordHash,
      passwordRecord.passwordSalt,
      passwordRecord.passwordIterations,
      TERMS_VERSION,
      now,
      now,
      now
    ).run();

    return json({
      ok: true,
      message: "Registration successful. Please sign in."
    }, 201);
  } catch (error) {
    const message = String(error?.message || error);
    if (/unique constraint failed/i.test(message)) {
      return json({ error: "That username or email address is already registered." }, 409);
    }
    return json({ error: "Could not create the account. Please try again." }, 503);
  }
}

export async function onRequest() {
  return json({ error: "Method not allowed." }, 405);
}
