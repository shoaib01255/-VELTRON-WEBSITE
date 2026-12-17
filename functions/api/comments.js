const json = (data, status = 200) => new Response(JSON.stringify(data), {status, headers:{"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store"}});

export async function onRequestPost({request, env}) {
  if (!env.DB) return json({error:"The message service is not configured yet."}, 503);
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({error:"Request origin not allowed."}, 403);
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > 8000) return json({error:"Message is too large."}, 413);
  let body;
  try { body = await request.json(); } catch { return json({error:"Invalid request."}, 400); }
  // Honeypot: return a generic success to bots without storing their submission.
  if (typeof body.company === "string" && body.company.trim()) return json({ok:true}, 201);
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g," ") : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (name.length < 2 || name.length > 60) return json({error:"Name must be between 2 and 60 characters."}, 400);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({error:"Enter a valid email address."}, 400);
  if (message.length < 10 || message.length > 2000) return json({error:"Message must be between 10 and 2,000 characters."}, 400);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  try {
    await env.DB.prepare("INSERT INTO comments (id, name, email, message, status, created_at) VALUES (?, ?, ?, ?, 'new', ?)")
      .bind(id, name, email, message, createdAt).run();
    return json({ok:true, message:"Message submitted."}, 201);
  } catch (error) {
    return json({error:"Unable to save the message. The site administrator may need to finish database setup."}, 503);
  }
}

export async function onRequest(context) {
  return json({error:"Method not allowed."}, 405);
}
