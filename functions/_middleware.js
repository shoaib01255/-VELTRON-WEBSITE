import {
  getPublicUserSession,
  isUserAuthConfigured
} from "./_shared/user-auth.js";

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function verifyAccessJwt(token, env) {
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
  const team = String(env.CF_ACCESS_TEAM_DOMAIN || "")
    .replace(/^https?:\/\//, "")
    .replace(/\.cloudflareaccess\.com\/?$/, "")
    .replace(/\/$/, "");
  const audience = String(env.CF_ACCESS_AUD || "");
  const adminEmail = String(env.ADMIN_EMAIL || "").trim().toLowerCase();

  if (!team || !audience || !adminEmail || !header.kid || header.alg !== "RS256") return false;

  const issuer = `https://${team}.cloudflareaccess.com`;
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== issuer || !claims.exp || claims.exp <= now) return false;
  if (claims.nbf && claims.nbf > now) return false;

  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(audience)) return false;
  if (String(claims.email || "").toLowerCase() !== adminEmail) return false;

  const response = await fetch(`${issuer}/cdn-cgi/access/certs`, {
    headers: { "Accept": "application/json" }
  });
  if (!response.ok) return false;

  const jwks = await response.json();
  const jwk = (jwks.keys || []).find(key => key.kid === header.kid);
  if (!jwk) return false;

  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  return crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    decodeBase64Url(parts[2]),
    signed
  );
}

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
});

function isAdminPath(path) {
  return path === "/admin" ||
    path.startsWith("/admin/") ||
    path === "/api/admin" ||
    path.startsWith("/api/admin/");
}

function isStaticAsset(path) {
  return path.startsWith("/assets/") ||
    path.startsWith("/images/") ||
    path.startsWith("/fonts/") ||
    path === "/robots.txt" ||
    path === "/favicon.ico" ||
    path === "/_routes.json";
}

function isPublicAuthPath(path) {
  return [
    "/auth.html",
    "/login.html",
    "/register.html",
    "/terms.html",
    "/privacy.html"
  ].includes(path);
}

function redirect(location) {
  return new Response(null, {
    status: 302,
    headers: {
      "Location": location,
      "Cache-Control": "no-store"
    }
  });
}

async function protectAdmin(context, path) {
  const { request, env } = context;
  if (!env.CF_ACCESS_TEAM_DOMAIN || !env.CF_ACCESS_AUD || !env.ADMIN_EMAIL) {
    return new Response(
      "Admin access has not been configured. Set CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD and ADMIN_EMAIL in your Cloudflare Pages environment variables.",
      { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } }
    );
  }

  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) {
    return new Response("Sign in through Cloudflare Access to continue.", {
      status: 401,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  try {
    if (!await verifyAccessJwt(token, env)) {
      return new Response("Access denied.", {
        status: 403,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
      });
    }
  } catch {
    return new Response("Could not verify the Cloudflare Access session.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  return context.next();
}

export async function onRequest(context) {
  const path = new URL(context.request.url).pathname;

  // Preserve the separately protected legacy admin endpoints.
  if (isAdminPath(path)) return protectAdmin(context, path);

  // Public account entry points and static assets must load before sign-in.
  if (isStaticAsset(path) || path.startsWith("/api/auth/")) return context.next();

  if (!isUserAuthConfigured(context.env)) {
    if (path === "/") return redirect("/auth.html");
    if (isPublicAuthPath(path)) return context.next();
    return json({ error: "Public user authentication is not configured." }, 503);
  }

  let user;
  try {
    user = await getPublicUserSession(context.request, context.env);
  } catch {
    return json({ error: "Could not verify the user session. Please try again." }, 503);
  }

  if (isPublicAuthPath(path)) {
    if (user && ["/auth.html", "/login.html", "/register.html"].includes(path)) {
      return redirect("/index.html");
    }
    return context.next();
  }

  if (!user) {
    if (path.startsWith("/api/")) {
      return json({ error: "Sign in is required to access this resource." }, 401);
    }
    return redirect("/auth.html");
  }

  return context.next();
}
