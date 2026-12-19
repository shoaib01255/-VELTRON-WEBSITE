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
  "home",
  "about",
  "tokenomics",
  "utility",
  "roadmap",
  "technology",
  "security",
  "explorer",
  "whitepaper",
  "faq",
  "contact",
  "news_page",
  "branding",
  "settings"
]);

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return json({
      error: "D1 database binding DB is missing."
    }, 503);
  }

  const page = new URL(request.url).searchParams.get("page");

  if (!page || !allowedPages.has(page)) {
    return json({
      error: "Invalid or unsupported page."
    }, 400);
  }

  try {
    const row = await env.DB
      .prepare(
        "SELECT content_json, updated_at FROM cms_pages WHERE page_key = ?"
      )
      .bind(page)
      .first();

    if (!row) {
      return json({
        page,
        content: {},
        updatedAt: null
      });
    }

    const content = JSON.parse(row.content_json);

    if (
      !content ||
      typeof content !== "object" ||
      Array.isArray(content)
    ) {
      throw new Error("Invalid CMS content format.");
    }

    return json({
      page,
      content,
      updatedAt: row.updated_at
    });

  } catch (error) {
    return json({
      error: "Could not load CMS content.",
    }, 503);
  }
}

export async function onRequest() {
  return json({
    error: "Method not allowed."
  }, 405, {
    "Allow": "GET"
  });
}
