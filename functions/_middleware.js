import { getActivePublicSession } from "./_shared/public-session.js";

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

async function verifyAccessJwt(token, env) {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
  const team = String(env.CF_ACCESS_TEAM_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\.cloudflareaccess\.com\/?$/, "").replace(/\/$/, "");
  const audience = String(env.CF_ACCESS_AUD || "");
  const adminEmail = String(env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (!team || !audience || !adminEmail || !header.kid || header.alg !== "RS256") return false;
  const issuer = "https://" + team + ".cloudflareaccess.com";
  if (claims.iss !== issuer || !claims.exp || claims.exp <= Math.floor(Date.now() / 1000)) return false;
  if (claims.nbf && claims.nbf > Math.floor(Date.now() / 1000)) return false;
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(audience)) return false;
  if (String(claims.email || "").toLowerCase() !== adminEmail) return false;
  const response = await fetch(issuer + "/cdn-cgi/access/certs", {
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
  const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
  return crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    decodeBase64Url(parts[2]),
    signed
  );
}

function redirectTo(request, path) {
  return new Response(null, {
    status: 302,
    headers: {
      "Location": new URL(path, request.url).toString(),
      "Cache-Control": "no-store"
    }
  });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const path = url.pathname;

  // Keep the existing Cloudflare Access protection for the Admin Control Center.
  const isPrivate =
    path === "/admin" ||
    path.startsWith("/admin/") ||
    path === "/api/admin" ||
    path.startsWith("/api/admin/");

  if (isPrivate) {
    if (!context.env.CF_ACCESS_TEAM_DOMAIN || !context.env.CF_ACCESS_AUD || !context.env.ADMIN_EMAIL) {
      return new Response(
        "Admin access has not been configured. Set CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD and ADMIN_EMAIL in your Cloudflare Pages environment variables.",
        { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } }
      );
    }

    const token = context.request.headers.get("Cf-Access-Jwt-Assertion");
    if (!token) {
      return new Response("Sign in through Cloudflare Access to continue.", {
        status: 401,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
      });
    }

    try {
      if (!await verifyAccessJwt(token, context.env)) {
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

  // Protect the Main Website HTML pages. Welcome and account pages remain public.
  const isEntryPage = path === "/" || path === "/index.html";
  const isAuthPage = path === "/login.html" || path === "/register.html";
  const isHtmlPage = /\.html$/i.test(path);

  if (!isEntryPage && !isAuthPage && !isHtmlPage) {
    return context.next();
  }

  let session;
  try {
    session = await getActivePublicSession(context.request, context.env);
  } catch (error) {
    console.error("Public page session check failed:", error);
    return new Response("The VELTRON session service is temporarily unavailable.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }

  if (isEntryPage || isAuthPage) {
    if (session) return redirectTo(context.request, "/home.html");
    return context.next();
  }

  if (!session) {
    return redirectTo(context.request, "/login.html?reason=expired");
  }

  return context.next();
}
