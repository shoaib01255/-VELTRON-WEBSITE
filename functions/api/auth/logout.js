import {
  clearUserSessionCookie,
  isSameOriginRequest,
  isUserAuthConfigured,
  revokeUserSession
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
  if (isUserAuthConfigured(env)) {
    try { await revokeUserSession(request, env); }
    catch { return json({ error: "Could not end the session securely." }, 503); }
  }
  return json({ ok: true }, 200, { "Set-Cookie": clearUserSessionCookie() });
}

export async function onRequest() {
  return json({ error: "Method not allowed." }, 405);
}
