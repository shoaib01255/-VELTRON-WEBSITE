
const PASSWORD_ITERATIONS = 600000;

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

function base64Url(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function hashPassword(password) {
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations: PASSWORD_ITERATIONS
    },
    key,
    256
  );

  const derivedHash = new Uint8Array(derivedBits);

  return [
    "pbkdf2_sha256",
    PASSWORD_ITERATIONS,
    base64Url(salt),
    base64Url(derivedHash)
  ].join("$");
}

function errorResponse(code, message, status) {
  return jsonResponse({
    ok: false,
    code,
    message
  }, status);
}

export async function onRequestPost({ request, env }) {
  try {
    // Check database configuration.
    if (!env.DB) {
      return errorResponse(
        "SERVICE_UNAVAILABLE",
        "Registration service is not configured.",
        503
      );
    }

    // Accept same-origin requests only.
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

    // Require JSON.
    const contentType = request.headers.get("Content-Type") || "";

    if (!contentType.toLowerCase().startsWith("application/json")) {
      return errorResponse(
        "INVALID_CONTENT_TYPE",
        "JSON content is required.",
        415
      );
    }

    // Limit the request body.
    const rawBody = await request.text();
    const bodySize = new TextEncoder().encode(rawBody).byteLength;

    if (bodySize > 8192) {
      return errorResponse(
        "REQUEST_TOO_LARGE",
        "Request body is too large.",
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

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return errorResponse(
        "INVALID_DATA",
        "Invalid registration data.",
        400
      );
    }

    // Validate input types.
    if (
      typeof data.fullName !== "string" ||
      typeof data.username !== "string" ||
      typeof data.email !== "string" ||
      typeof data.password !== "string"
    ) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Please provide all required fields.",
        400
      );
    }

    // Normalize input.
    const fullName = data.fullName
      .normalize("NFC")
      .trim()
      .replace(/\s+/g, " ");

    const username = data.username.trim();

    const email = data.email.trim().toLowerCase();

    const password = data.password;

    // Validate full name.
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

    // Validate username.
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Username must contain 3–24 letters, numbers or underscores.",
        400
      );
    }

    // Validate email.
    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
    ) {
      return errorResponse(
        "VALIDATION_ERROR",
        "Please enter a valid email address.",
        400
      );
    }

    // Validate password.
    const passwordLength = Array.from(password).length;
    const passwordBytes = new TextEncoder().encode(password).byteLength;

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

    // Validate terms acceptance on the server.
    if (data.termsAccepted !== true) {
      return errorResponse(
        "TERMS_REQUIRED",
        "You must accept the terms before registering.",
        400
      );
    }

    // Check duplicate username.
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

    // Check duplicate email.
    const existingEmail = await env.DB
      .prepare(
        "SELECT id FROM public_users WHERE email = ? LIMIT 1"
      )
      .bind(email)
      .first();

    if (existingEmail) {
      return errorResponse(
        "EMAIL_TAKEN",
        "This email address is already registered.",
        409
      );
    }

    // Hash the password.
    const passwordHash = await hashPassword(password);

    const userId = crypto.randomUUID();
    const activityId = crypto.randomUUID();
    const now = new Date().toISOString();

    // Insert user and registration history atomically.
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

    await env.DB.batch([
      insertUser,
      insertActivity
    ]);

    return jsonResponse({
      ok: true,
      message: "Account created successfully."
    }, 201);

  } catch (error) {
    // Handle simultaneous duplicate registration attempts.
    try {
      if (env.DB) {
        const body = await errorContext(request);

        if (body.username) {
          const duplicate = await env.DB
            .prepare(
              "SELECT id FROM public_users WHERE username = ? LIMIT 1"
            )
            .bind(body.username)
            .first();

          if (duplicate) {
            return errorResponse(
              "USERNAME_TAKEN",
              "This username is already registered.",
              409
            );
          }
        }

        if (body.email) {
          const duplicate = await env.DB
            .prepare(
              "SELECT id FROM public_users WHERE email = ? LIMIT 1"
            )
            .bind(body.email)
            .first();

          if (duplicate) {
            return errorResponse(
              "EMAIL_TAKEN",
              "This email address is already registered.",
              409
            );
          }
        }
      }
    } catch {
      // Continue to generic error response.
    }

    console.error("Registration API failed:", error);

    return errorResponse(
      "REGISTRATION_FAILED",
      "Registration could not be completed. Please try again.",
      500
    );
  }
}

// This helper is not used to log or store request data.
// It is used only for duplicate checking after a database race.
async function errorContext(request) {
  const raw = await request.clone().text();

  try {
    const data = JSON.parse(raw);

    return {
      username:
        typeof data.username === "string"
          ? data.username.trim()
          : "",
      email:
        typeof data.email === "string"
          ? data.email.trim().toLowerCase()
          : ""
    };
  } catch {
    return {};
  }
}
