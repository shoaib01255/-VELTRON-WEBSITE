import {
  clearPublicSessionCookie,
  hashPublicSessionToken,
  isSameOriginRequest,
  readPublicSessionToken
} from "../../_shared/public-session.js";

function json(data, status = 200, cookie = null) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  };

  if (cookie) headers["Set-Cookie"] = cookie;

  return new Response(JSON.stringify(data), { status, headers });
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") {
    return json({ ok: false, error: "Method not allowed." }, 405);
  }

  if (!isSameOriginRequest(request)) {
    return json({ ok: false, error: "Request origin is not allowed." }, 403);
  }

  try {
    const token = readPublicSessionToken(request);

    if (token && env.DB) {
      const tokenHash = await hashPublicSessionToken(token);
      await env.DB.prepare(
        "UPDATE public_sessions SET revoked_at = ? " +
        "WHERE token_hash = ? AND revoked_at IS NULL"
      ).bind(new Date().toISOString(), tokenHash).run();
    }

    return json(
      { ok: true, message: "Session ended." },
      200,
      clearPublicSessionCookie()
    );
  } catch (error) {
    console.error("Public logout error:", error);
    return json(
      { ok: false, error: "Session ended in this browser; server expiry remains enforced." },
      200,
      clearPublicSessionCookie()
    );
  }
}
