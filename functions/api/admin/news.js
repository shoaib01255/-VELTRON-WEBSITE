const json = (data, status = 200) => new Response(JSON.stringify(data), {status, headers:{"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store"}});
const allowedCategories = ["Project Update", "Development", "Ecosystem", "Security", "Service Notice"];
const clean = value => typeof value === "string" ? value.trim() : "";

export async function onRequestGet({request, env}) {
  if (!env.DB) return json({error:"Database binding DB is not configured."}, 503);
  const status = new URL(request.url).searchParams.get("status") || "all";
  try {
    let result;
    if (["draft", "published", "archived"].includes(status)) {
      result = await env.DB.prepare("SELECT id, title, category, summary, content, status, created_at, updated_at, published_at FROM news WHERE status = ? ORDER BY updated_at DESC LIMIT 200").bind(status).all();
    } else {
      result = await env.DB.prepare("SELECT id, title, category, summary, content, status, created_at, updated_at, published_at FROM news ORDER BY updated_at DESC LIMIT 200").all();
    }
    return json({articles:result.results || []});
  } catch {
    return json({error:"Could not load news. Check that the D1 migration has been applied."}, 503);
  }
}

export async function onRequestPost({request, env}) {
  if (!env.DB) return json({error:"Database binding DB is not configured."}, 503);
  let body; try { body = await request.json(); } catch { return json({error:"Invalid request."}, 400); }
  const title=clean(body.title), category=clean(body.category), summary=clean(body.summary), content=clean(body.content);
  const status=body.status === "published" ? "published" : "draft";
  if (title.length < 4 || title.length > 120) return json({error:"Title must be 4–120 characters."}, 400);
  if (!allowedCategories.includes(category)) return json({error:"Choose a valid news category."}, 400);
  if (summary.length < 10 || summary.length > 240) return json({error:"Summary must be 10–240 characters."}, 400);
  if (content.length < 20 || content.length > 10000) return json({error:"Article content must be 20–10,000 characters."}, 400);
  const id=crypto.randomUUID(), now=new Date().toISOString(), publishedAt=status === "published" ? now : null;
  try {
    await env.DB.prepare("INSERT INTO news (id,title,category,summary,content,status,created_at,updated_at,published_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .bind(id,title,category,summary,content,status,now,now,publishedAt).run();
    return json({ok:true,id},201);
  } catch { return json({error:"Could not save the article. Check the D1 migration."},503); }
}

export async function onRequestPatch({request, env}) {
  if (!env.DB) return json({error:"Database binding DB is not configured."}, 503);
  let body; try { body = await request.json(); } catch { return json({error:"Invalid request."},400); }
  const id=clean(body.id), title=clean(body.title), category=clean(body.category), summary=clean(body.summary), content=clean(body.content);
  const status = ["draft","published","archived"].includes(body.status) ? body.status : "draft";
  if (!id) return json({error:"Article ID is required."},400);
  if (title.length < 4 || title.length > 120) return json({error:"Title must be 4–120 characters."},400);
  if (!allowedCategories.includes(category)) return json({error:"Choose a valid news category."},400);
  if (summary.length < 10 || summary.length > 240) return json({error:"Summary must be 10–240 characters."},400);
  if (content.length < 20 || content.length > 10000) return json({error:"Article content must be 20–10,000 characters."},400);
  const now=new Date().toISOString();
  try {
    const result=await env.DB.prepare("UPDATE news SET title=?,category=?,summary=?,content=?,status=?,updated_at=?,published_at=CASE WHEN ?='published' THEN COALESCE(published_at, ?) ELSE published_at END WHERE id=?")
      .bind(title,category,summary,content,status,now,status,now,id).run();
    if (!result.meta?.changes) return json({error:"Article not found."},404);
    return json({ok:true});
  } catch { return json({error:"Could not update the article."},503); }
}

export async function onRequestDelete({request, env}) {
  if (!env.DB) return json({error:"Database binding DB is not configured."},503);
  const id=new URL(request.url).searchParams.get("id");
  if (!id) return json({error:"Article ID is required."},400);
  try {
    const result=await env.DB.prepare("DELETE FROM news WHERE id=?").bind(id).run();
    if (!result.meta?.changes) return json({error:"Article not found."},404);
    return json({ok:true});
  } catch { return json({error:"Could not delete the article."},503); }
}

export async function onRequest(context) { return json({error:"Method not allowed."},405); }
