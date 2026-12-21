const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });

// =======================================
// GET — ACTIVE PUBLIC NOTIFICATIONS
// =======================================

export async function onRequestGet({ env }) {
  if (!env.DB) {
    return json({
      ok: false,
      error: "Public database binding DB is not configured."
    }, 503);
  }

  const now = Math.floor(Date.now() / 1000);

  try {
    const result = await env.DB.prepare(`
      SELECT
        id,
        source,
        title,
        message,
        start_at,
        expire_at,
        created_at
      FROM site_notifications
      WHERE status = 'published'
        AND start_at <= ?
        AND (
          expire_at IS NULL
          OR expire_at > ?
        )
      ORDER BY created_at DESC
      LIMIT 100
    `).bind(now, now).all();

    return json({
      ok: true,
      count: (result.results || []).length,
      notifications: result.results || []
    });

  } catch (error) {
    return json({
      ok: false,
      error: "Could not load public notifications."
    }, 503);
  }
}

// =======================================
// OTHER METHODS — NOT ALLOWED
// =======================================

export async function onRequest() {
  return json({
    ok: false,
    error: "Method not allowed."
  }, 405);
}
