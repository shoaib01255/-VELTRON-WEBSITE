"use strict";

// =====================================
// VELTRON PUBLIC PUSH CONFIGURATION API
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
// GET PUBLIC VAPID KEY
// =====================================

export async function onRequestGet({ env }) {

  const publicKey =
    typeof env.VAPID_PUBLIC_KEY === "string"
      ? env.VAPID_PUBLIC_KEY.trim()
      : "";

  // Check configuration.
  if (!publicKey) {
    return jsonResponse({
      ok: false,
      error: "VELTRON Push is not configured yet."
    }, 503);
  }

  // Validate Base64URL format.
  if (
    !/^[A-Za-z0-9_-]+$/.test(publicKey)
  ) {
    return jsonResponse({
      ok: false,
      error: "Invalid VELTRON Push public key configuration."
    }, 503);
  }

  // Return public key only.
  return jsonResponse({
    ok: true,
    publicKey
  });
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
