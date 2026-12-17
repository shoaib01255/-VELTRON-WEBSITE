const json = (data, status = 200) => new Response(JSON.stringify(data), {status, headers:{"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store"}});

export async function onRequestGet({request, env}) {
  if (!env.DB) return json({error:"Database binding DB is not configured."}, 503);
  const status = new URL(request.url).searchParams.get("status") || "all";
  try {
    let result;
    if (["new","read","archived"].includes(status)) {
      result = await env.DB.prepare("SELECT id, name, email, message, status, created_at FROM comments WHERE status = ? ORDER BY created_at DESC LIMIT 200").bind(status).all();
    } else {
      result = await env.DB.prepare("SELECT id, name, email, message, status, created_at FROM comments ORDER BY created_at DESC LIMIT 200").all();
    }
    return json({messages:result.results || []});
  } catch {
    return json({error:"Could not read messages. Check that the D1 migration has been applied."}, 503);
  }
}

export async function onRequestPatch({request, env}) {
  if (!env.DB) return json({error:"Database binding DB is not configured."}, 503);
  let body; try { body = await request.json(); } catch { return json({error:"Invalid request."}, 400); }
  if (typeof body.id !== "string" || !body.id || !["new","read","archived"].includes(body.status)) return json({error:"Invalid message update."}, 400);
  try {
    const result = await env.DB.prepare("UPDATE comments SET status = ? WHERE id = ?").bind(body.status, body.id).run();
    if (!result.meta?.changes) return json({error:"Message not found."}, 404);
    return json({ok:true});
  } catch { return json({error:"Could not update message."}, 503); }
}

export async function onRequestDelete({request, env}) {
  if (!env.DB) return json({error:"Database binding DB is not configured."}, 503);
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return json({error:"Message ID is required."}, 400);
  try {
    const result = await env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
    if (!result.meta?.changes) return json({error:"Message not found."}, 404);
    return json({ok:true});
  } catch { return json({error:"Could not delete message."}, 503); }
}

export async function onRequest(context) { return json({error:"Method not allowed."}, 405); }
