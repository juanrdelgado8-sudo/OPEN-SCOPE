
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function cleanHTML(value) {
  return value
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function extractResults(html) {
  const results = [];
  const blocks = html.match(
    /<div class="result[^"]*"[\s\S]*?<\/div>\s*<\/div>/gi
  ) || [];

  for (const block of blocks) {
    const link = block.match(
      /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i
    );

    const snippet = block.match(
      /class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/i
    );

    if (!link) continue;

    let url = link[1];

    try {
      const parsed = new URL(url, "https://duckduckgo.com");
      const redirected = parsed.searchParams.get("uddg");
      if (redirected) url = redirected;
    } catch {
      continue;
    }

    if (!url.startsWith("https://") &&
        !url.startsWith("http://")) continue;

    results.push({
      title: cleanHTML(link[2]),
      url,
      snippet: snippet ? cleanHTML(snippet[1]) : ""
    });

    if (results.length >= 20) break;
  }

  return results;
}

export default {
  async fetch(request) {
    const headers = {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    if (request.method !== "GET") {
      return Response.json(
        { error: "Method not allowed" },
        { status: 405, headers }
      );
    }

    const url = new URL(request.url);

    if (url.pathname !== "/search") {
      return Response.json({
        name: "OPEN-SCOPE",
        status: "online",
        version: "0.1.0",
        message: "Privacy-first search backend"
      }, { headers });
    }

    const query = (url.searchParams.get("q") || "").trim();

    if (!query || query.length > 300) {
      return Response.json(
        { error: "Enter a search query of 1 to 300 characters." },
        { status: 400, headers }
      );
    }

    try {
      const upstream = await fetch(
        "https://html.duckduckgo.com/html/?q=" +
        encodeURIComponent(query),
        {
          headers: {
            "User-Agent": "Mozilla/5.0 OPEN-SCOPE Search/0.1",
            "Accept": "text/html"
          }
        }
      );

      if (!upstream.ok) {
        throw new Error("Search provider returned HTTP " + upstream.status);
      }

      const html = await upstream.text();
      const results = extractResults(html);

      return Response.json({
        engine: "OPEN-SCOPE",
        provider: "DuckDuckGo",
        query,
        count: results.length,
        results
      }, { headers });

    } catch (error) {
      return Response.json({
        error: "Search provider temporarily unavailable.",
        detail: error.message
      }, { status: 502, headers });
    }
  }
};

