export const PUBLIC_SESSION_COOKIE = "__Host-veltron_session";
export const PUBLIC_SESSION_IDLE_SECONDS = 20 * 60;

export function readPublicSessionToken(request) {
  const cookieHeader = request.headers.get("Cookie") || "";
  const prefix = PUBLIC_SESSION_COOKIE + "=";
  const entry = cookieHeader
    .split(";")
    .map(part => part.trim())
    .find(part => part.startsWith(prefix));

  return entry ? entry.slice(prefix.length) : "";
}

export async function hashPublicSessionToken(token) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );

  let binary = "";
  for (const byte of new Uint8Array(digest)) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export async function getActivePublicSession(request, env) {
  if (!env.DB) {
    throw new Error("Public session database is not configured.");
  }

  const token = readPublicSessionToken(request);
  if (!token) return null;

  const tokenHash = await hashPublicSessionToken(token);

  const record = await env.DB.prepare(
    "SELECT s.id, s.user_id, s.expires_at, s.revoked_at, u.status " +
    "FROM public_sessions AS s " +
    "INNER JOIN public_users AS u ON u.id = s.user_id " +
    "WHERE s.token_hash = ? LIMIT 1"
  ).bind(tokenHash).first();

  if (!record || record.revoked_at || record.status !== "active") {
    return null;
  }

  const expiresAt = Date.parse(record.expires_at);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return null;
  }

  return { token, tokenHash, record };
}

export function makePublicSessionCookie(token, maxAge = PUBLIC_SESSION_IDLE_SECONDS) {
  return [
    PUBLIC_SESSION_COOKIE + "=" + token,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Max-Age=" + String(maxAge)
  ].join("; ");
}

export function clearPublicSessionCookie() {
  return [
    PUBLIC_SESSION_COOKIE + "=",
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    "Max-Age=0"
  ].join("; ");
}

export function isSameOriginRequest(request) {
  const expectedOrigin = new URL(request.url).origin;
  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");

  return !(
    (origin && origin !== expectedOrigin) ||
    fetchSite === "cross-site"
  );
}
