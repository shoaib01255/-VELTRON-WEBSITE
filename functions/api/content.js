const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders
    }
  });

const allowedPages = new Set([
  "home", "about", "tokenomics", "utility", "roadmap", "technology",
  "security", "explorer", "whitepaper", "faq", "contact", "news_page",
  "branding", "settings"
]);

function parsePublicContent(raw) {
  if (typeof raw !== "string" || !raw) return {};

  const content = JSON.parse(raw);

  if (!content || typeof content !== "object" || Array.isArray(content)) {
    throw new Error("Invalid CMS document.");
  }

  return content;
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "D1 database binding DB is missing." }, 503);

  const page = new URL(request.url).searchParams.get("page");
  if (!page || !allowedPages.has(page)) {
    return json({ error: "Invalid or unsupported page." }, 400);
  }

  try {
    const row = await env.DB.prepare(
      "SELECT published_json, content_json, published_at, updated_at FROM cms_pages WHERE page_key = ?"
    ).bind(page).first();

    if (!row) {
      return json({
        page,
        content: {},
        publishedAt: null,
        updatedAt: null
      });
    }

    // Public visitors must never receive unpublished draft_json.
    // content_json is retained as a compatibility fallback for older rows
    // and is also backfilled into published_json by migration 0005.
    const publishedSource = row.published_json ?? row.content_json ?? "{}";
    const content = parsePublicContent(publishedSource);

    return json({
      page,
      content,
      publishedAt: row.published_at || null,
      updatedAt: row.updated_at
    });
  } catch {
    return json({ error: "Could not load published CMS content." }, 503);
  }
}

export async function onRequest() {
  return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
}
