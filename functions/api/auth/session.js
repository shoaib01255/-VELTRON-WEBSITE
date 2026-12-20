import {
  PUBLIC_SESSION_IDLE_SECONDS,
  clearPublicSessionCookie,
  getActivePublicSession,
  isSameOriginRequest,
  makePublicSessionCookie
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

async function handlePost({ request, env }) {
  if (!env.DB) {
    return json({ ok: false, error: "Session service is not configured." }, 503);
  }

  if (!isSameOriginRequest(request)) {
    return json({ ok: false, error: "Request origin is not allowed." }, 403);
  }

  try {
    const session = await getActivePublicSession(request, env);

    if (!session) {
      return json(
        { ok: false, code: "SESSION_EXPIRED", error: "Please log in again." },
        401,
        clearPublicSessionCookie()
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const newExpiry = new Date(
      now.getTime() + PUBLIC_SESSION_IDLE_SECONDS * 1000
    ).toISOString();

    const result = await env.DB.prepare(
      "UPDATE public_sessions SET expires_at = ? " +
      "WHERE id = ? AND revoked_at IS NULL AND expires_at > ?"
    ).bind(newExpiry, session.record.id, nowIso).run();

    if (!result.meta || result.meta.changes !== 1) {
      return json(
        { ok: false, code: "SESSION_EXPIRED", error: "Please log in again." },
        401,
        clearPublicSessionCookie()
      );
    }

    return json(
      { ok: true, expires_at: newExpiry },
      200,
      makePublicSessionCookie(session.token)
    );
  } catch (error) {
    console.error("Public session refresh error:", error);
    return json({ ok: false, error: "Could not refresh the session." }, 503);
  }
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") {
    return json({ ok: false, error: "Method not allowed." }, 405);
  }

  return handlePost({ request, env });
}
