const json = (data, status = 200) => new Response(JSON.stringify(data), {status, headers:{"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store"}});

export async function onRequestGet({env}) {
  if (!env.DB) return json({error:"News service is not configured yet."}, 503);
  try {
    const result = await env.DB.prepare("SELECT id, title, category, summary, content, published_at FROM news WHERE status = 'published' ORDER BY published_at DESC LIMIT 100").all();
    return json({articles:result.results || []});
  } catch {
    return json({error:"News is temporarily unavailable. The administrator may need to apply the database migration."}, 503);
  }
}

export async function onRequest(context) {
  return json({error:"Method not allowed."}, 405);
}
