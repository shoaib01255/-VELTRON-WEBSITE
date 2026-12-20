const ITERATIONS = 100000;
import { hashPassword } from "../../_shared/password.js";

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
    message
  }, status);
}

export async function onRequestPost({ request, env }) {
  let username = "";
  let email = "";

  try {
    // Database and secret configuration
    if (!env.DB) {
      return errorResponse(
        "SERVICE_UNAVAILABLE",
        "Database is not configured.",
        503
      );
    }

    if (
      typeof env.PASSWORD_PEPPER !== "string" ||
      new TextEncoder().encode(env.PASSWORD_PEPPER).length < 32
    ) {
      return errorResponse(
        "SERVICE_UNAVAILABLE",
        "Password security is not configured.",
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

    // JSON content only
    const contentType = request.headers.get("Content-Type") || "";

    if (!contentType.toLowerCase().startsWith("application/json")) {
      return errorResponse(
        "INVALID_CONTENT_TYPE",
        "JSON content is required.",
        415
      );
    }

    // Request size limit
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
        "Invalid JSON data.",
        400
      );
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Invalid registration information.",
        400
      );
    }

    if (
      typeof data.fullName !== "string" ||
      typeof data.username !== "string" ||
      typeof data.email !== "string" ||
      typeof data.password !== "string"
    ) {
      return errorResponse(
        "VALIDATION_ERROR",
        "All required fields must be provided.",
        400
      );
    }

    // Normalize information
    const fullName = data.fullName
      .normalize("NFC")
      .trim()
      .replace(/\s+/g, " ");

    username = data.username.trim();
    email = data.email.trim().toLowerCase();

    const password = data.password;

    // Validate full name
    const nameLength = Array.from(fullName).length;

    if (
      nameLength < 2 ||
      nameLength > 80 ||
      /[\u0000-\u001F\u007F]/u.test(fullName)
    ) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Full name must contain 2–80 valid characters.",
        400
      );
    }

    // Validate username
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Username must contain 3–24 letters, numbers or underscores.",
        400
      );
    }

    // Validate email
    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
    ) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Enter a valid email address.",
        400
      );
    }

    // Validate password
    const passwordLength = Array.from(password).length;
    const passwordBytes =
      new TextEncoder().encode(password).length;

    if (
      passwordLength < 12 ||
      passwordLength > 128 ||
      passwordBytes > 1024
    ) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Password must contain 12–128 characters.",
        400
      );
    }

    // Require terms acceptance
    if (data.termsAccepted !== true) {
      return errorResponse(
        "TERMS_REQUIRED",
        "Accept the terms before registering.",
        400
      );
    }

    // Check existing username
    const existingUsername = await env.DB
      .prepare(
        "SELECT id FROM public_users WHERE username = ? LIMIT 1"
      )
      .bind(username)
      .first();

    if (existingUsername) {
      return errorResponse(
        "USERNAME_TAKEN",
        "This username is already registered.",
        409
      );
    }

    // Check existing email
    const existingEmail = await env.DB
      .prepare(
        "SELECT id FROM public_users WHERE email = ? LIMIT 1"
      )
      .bind(email)
      .first();

    if (existingEmail) {
      return errorResponse(
        "EMAIL_TAKEN",
        "This email is already registered.",
        409
      );
    }

    // Hash password
    const passwordHash = await hashPassword(
      password,
      env.PASSWORD_PEPPER
    );

    const userId = crypto.randomUUID();
    const activityId = crypto.randomUUID();
    const now = new Date().toISOString();

    // Insert user
    const insertUser = env.DB
      .prepare(`
        INSERT INTO public_users (
          id,
          full_name,
          username,
          email,
          password_hash,
          terms_accepted_at,
          created_at,
          status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
      `)
      .bind(
        userId,
        fullName,
        username,
        email,
        passwordHash,
        now,
        now
      );

    // Insert registration history
    const insertActivity = env.DB
      .prepare(`
        INSERT INTO public_user_activity (
          id,
          user_id,
          event_type,
          created_at
        )
        VALUES (?, ?, 'registration', ?)
      `)
      .bind(
        activityId,
        userId,
        now
      );

    // Execute both operations atomically
    await env.DB.batch([
      insertUser,
      insertActivity
    ]);

    return jsonResponse({
      ok: true,
      message: "Account created successfully."
    }, 201);

  } catch (error) {
    const message = String(error?.message || "");

    // Handle simultaneous duplicate requests
    if (message.includes("public_users.username")) {
      return errorResponse(
        "USERNAME_TAKEN",
        "This username is already registered.",
        409
      );
    }

    if (message.includes("public_users.email")) {
      return errorResponse(
        "EMAIL_TAKEN",
        "This email is already registered.",
        409
      );
    }

    console.error("Registration API error:", error);

    return errorResponse(
      "REGISTRATION_FAILED",
      "Registration could not be completed.",
      500
    );
  }
}
