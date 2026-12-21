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

function errorResponse(code, message, status) {
  return jsonResponse({
    ok: false,
    code,
    error: message
  }, status);
}

// =====================================
// SUBSCRIPTION VALIDATION
// =====================================

function validateSubscription(subscription) {
  if (
    !subscription ||
    typeof subscription !== "object" ||
    Array.isArray(subscription)
  ) {
    return false;
  }

  if (
    typeof subscription.endpoint !== "string" ||
    subscription.endpoint.length > 4096
  ) {
    return false;
  }

  let endpoint;

  try {
    endpoint = new URL(subscription.endpoint);
  } catch {
    return false;
  }

  if (
    endpoint.protocol !== "https:" ||
    endpoint.username ||
    endpoint.password
  ) {
    return false;
  }

  if (
    !subscription.keys ||
    typeof subscription.keys !== "object"
  ) {
    return false;
  }

  const p256dh = subscription.keys.p256dh;
  const auth = subscription.keys.auth;

  if (
    typeof p256dh !== "string" ||
    typeof auth !== "string"
  ) {
    return false;
  }

  if (
    !/^[A-Za-z0-9_-]{40,200}$/.test(p256dh) ||
    !/^[A-Za-z0-9_-]{16,100}$/.test(auth)
  ) {
    return false;
  }

  const expirationTime = subscription.expirationTime;

  if (
    expirationTime !== null &&
    expirationTime !== undefined &&
    (
      typeof expirationTime !== "number" ||
      !Number.isFinite(expirationTime) ||
      expirationTime < 0
    )
  ) {
    return false;
  }

  return true;
}

// =====================================
// REGISTER PUSH SUBSCRIPTION
// =====================================

export async function onRequestPost({ request, env }) {
  try {

    // =====================================
    // DATABASE CONFIGURATION
    // =====================================

    if (!env.DB) {
      return errorResponse(
        "SERVICE_UNAVAILABLE",
        "Push database is not configured.",
        503
      );
    }

    // =====================================
    // SAME-ORIGIN PROTECTION
    // =====================================

    if (!isSameOriginRequest(request)) {
      return errorResponse(
        "INVALID_ORIGIN",
        "Request origin is not allowed.",
        403
      );
    }

    // =====================================
    // CONTENT TYPE VALIDATION
    // =====================================

    const contentType =
      request.headers.get("Content-Type") || "";

    if (
      !contentType.toLowerCase().startsWith("application/json")
    ) {
      return errorResponse(
        "INVALID_CONTENT_TYPE",
        "JSON content is required.",
        415
      );
    }

    // =====================================
    // REQUEST SIZE LIMIT
    // =====================================

    const rawBody = await request.text();

    if (
      new TextEncoder().encode(rawBody).length > 16384
    ) {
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
      Array.isArray(data)
    ) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Invalid subscription information.",
        400
      );
    }

    // =====================================
    // VERIFY ACTIVE USER SESSION
    // =====================================

    const session = await getActivePublicSession(
      request,
      env
    );

    if (!session) {
      return errorResponse(
        "SESSION_EXPIRED",
        "Please log in before enabling notifications.",
        401
      );
    }

    // =====================================
    // VERIFY USER NOTIFICATION CONSENT
    // =====================================

    const user = await env.DB
      .prepare(`
        SELECT id, status, notification_consent
        FROM public_users
        WHERE id = ?
        LIMIT 1
      `)
      .bind(session.record.user_id)
      .first();

    if (
      !user ||
      user.status !== "active"
    ) {
      return errorResponse(
        "ACCOUNT_UNAVAILABLE",
        "Your account is not available.",
        403
      );
    }

    if (user.notification_consent !== 1) {
      return errorResponse(
        "CONSENT_REQUIRED",
        "Notification consent is not enabled for this account.",
        403
      );
    }

    // =====================================
    // VALIDATE PUSH SUBSCRIPTION
    // =====================================

    const subscription = data.subscription;

    if (!validateSubscription(subscription)) {
      return errorResponse(
        "INVALID_SUBSCRIPTION",
        "Invalid browser push subscription.",
        400
      );
    }

    const endpoint = subscription.endpoint;
    const p256dh = subscription.keys.p256dh;
    const auth = subscription.keys.auth;

    const expirationTime =
      subscription.expirationTime ?? null;

    const now = new Date().toISOString();

    // =====================================
    // SAVE SUBSCRIPTION
    // =====================================

    const subscriptionId = crypto.randomUUID();

    await env.DB
      .prepare(`
        INSERT INTO push_subscriptions (
          id,
          user_id,
          endpoint,
          p256dh,
          auth,
          expiration_time,
          created_at,
          updated_at,
          revoked_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)

        ON CONFLICT(endpoint) DO UPDATE SET
          user_id = excluded.user_id,
          p256dh = excluded.p256dh,
          auth = excluded.auth,
          expiration_time = excluded.expiration_time,
          updated_at = excluded.updated_at,
          revoked_at = NULL
      `)
      .bind(
        subscriptionId,
        user.id,
        endpoint,
        p256dh,
        auth,
        expirationTime,
        now,
        now
      )
      .run();

    // =====================================
    // SUCCESS
    // =====================================

    return jsonResponse({
      ok: true,
      message: "Push subscription saved successfully."
    }, 200);

  } catch (error) {

    console.error(
      "VELTRON Push subscription error:",
      error
    );

    return errorResponse(
      "SUBSCRIPTION_FAILED",
      "Could not save the push subscription.",
      503
    );
  }
}

// =====================================
// REJECT OTHER HTTP METHODS
// =====================================

export async function onRequest() {
  return errorResponse(
    "METHOD_NOT_ALLOWED",
    "Method not allowed.",
    405
  );
}
