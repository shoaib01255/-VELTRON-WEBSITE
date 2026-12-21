import {
  getActivePublicSession,
  isSameOriginRequest
} from "../../_shared/public-session.js";

// =====================================
// RESPONSE HELPERS
// =====================================

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

// =====================================
// UNSUBSCRIBE API
// =====================================

export async function onRequestPost({ request, env }) {
  try {

    // Database configuration
    if (!env.DB) {
      return jsonResponse({
        ok: false,
        error: "Push database is not configured."
      }, 503);
    }

    // Same-origin protection
    if (!isSameOriginRequest(request)) {
      return jsonResponse({
        ok: false,
        error: "Request origin is not allowed."
      }, 403);
    }

    // Validate JSON content
    const contentType =
      request.headers.get("Content-Type") || "";

    if (
      !contentType.toLowerCase().startsWith("application/json")
    ) {
      return jsonResponse({
        ok: false,
        error: "JSON content is required."
      }, 415);
    }

    // Request size limit
    const rawBody = await request.text();

    if (
      new TextEncoder().encode(rawBody).length > 8192
    ) {
      return jsonResponse({
        ok: false,
        error: "Request is too large."
      }, 413);
    }

    // Parse JSON
    let data;

    try {
      data = JSON.parse(rawBody);
    } catch {
      return jsonResponse({
        ok: false,
        error: "Invalid JSON request."
      }, 400);
    }

    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      typeof data.endpoint !== "string" ||
      data.endpoint.length > 4096
    ) {
      return jsonResponse({
        ok: false,
        error: "Invalid subscription endpoint."
      }, 400);
    }

    // Validate endpoint URL
    let endpoint;

    try {
      endpoint = new URL(data.endpoint);
    } catch {
      return jsonResponse({
        ok: false,
        error: "Invalid subscription endpoint."
      }, 400);
    }

    if (
      endpoint.protocol !== "https:" ||
      endpoint.username ||
      endpoint.password
    ) {
      return jsonResponse({
        ok: false,
        error: "Invalid subscription endpoint."
      }, 400);
    }

    // Verify active user session
    const session = await getActivePublicSession(
      request,
      env
    );

    if (!session) {
      return jsonResponse({
        ok: false,
        code: "SESSION_EXPIRED",
        error: "Please log in again."
      }, 401);
    }

    // Revoke only this user's matching device subscription.
    // Other devices and other user accounts remain unchanged.

    const now = new Date().toISOString();

    await env.DB
      .prepare(`
        UPDATE push_subscriptions
        SET
          revoked_at = ?,
          updated_at = ?
        WHERE
          user_id = ?
          AND endpoint = ?
          AND revoked_at IS NULL
      `)
      .bind(
        now,
        now,
        session.record.user_id,
        endpoint.href
      )
      .run();

    return jsonResponse({
      ok: true,
      message: "Push subscription disabled successfully."
    });

  } catch (error) {

    console.error(
      "VELTRON Push unsubscribe error:",
      error
    );

    return jsonResponse({
      ok: false,
      error: "Could not disable the push subscription."
    }, 503);
  }
}

// =====================================
// REJECT OTHER HTTP METHODS
// =====================================

export async function onRequest() {
  return jsonResponse({
    ok: false,
    error: "Method not allowed."
  }, 405);
}
