import {
  clearUserSessionCookie,
  getPublicUserSession,
  isUserAuthConfigured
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

export async function onRequestGet({ request, env }) {
  if (!isUserAuthConfigured(env)) {
    return json({ configured: false, authenticated: false }, 503);
  }

  try {
    const user = await getPublicUserSession(request, env);
    if (!user) {
      return json(
        { configured: true, authenticated: false },
        200,
        { "Set-Cookie": clearUserSessionCookie() }
      );
    }

    return json({
      configured: true,
      authenticated: true,
      user: {
        fullName: user.fullName,
        username: user.username
      }
    });
  } catch {
    return json({ configured: true, authenticated: false }, 503);
  }
}

export async function onRequest() {
  return json({ error: "Method not allowed." }, 405);
}
