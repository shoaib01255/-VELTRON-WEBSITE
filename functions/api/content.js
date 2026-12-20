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

function parsePublicContent(value) {
  if (typeof value !== "string" || !value) return {};
  const content = JSON.parse(value);

  if (!content || typeof content !== "object" || Array.isArray(content)) {
    throw new Error("Invalid CMS content format.");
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
    let row;
    let versioned = true;

    try {
      row = await env.DB.prepare(
        "SELECT published_json, updated_at, published_at FROM cms_pages WHERE page_key = ?"
      ).bind(page).first();
    } catch (error) {
      const message = String(error?.message || error);
      if (!/no such column.*published_json|published_json.*no such column/i.test(message)) {
        throw error;
      }

      // Temporary compatibility for environments where migration 0005 is not yet applied.
      versioned = false;
      row = await env.DB.prepare(
        "SELECT content_json, updated_at FROM cms_pages WHERE page_key = ?"
      ).bind(page).first();
    }

    if (!row) {
      return json({ page, content: {}, updatedAt: null, publishedAt: null });
    }

    // Never expose draft_json through this public endpoint.
    const content = versioned
      ? parsePublicContent(row.published_json)
      : parsePublicContent(row.content_json);

    return json({
      page,
      content,
      updatedAt: row.updated_at,
      publishedAt: row.published_at || null
    });
  } catch {
    return json({ error: "Could not load published CMS content." }, 503);
  }
}

export async function onRequest() {
  return json({ error: "Method not allowed." }, 405, {
    "Allow": "GET"
  });
}
