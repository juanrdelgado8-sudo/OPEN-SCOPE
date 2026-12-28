function decodeHTML(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]*>/g, "")
    .trim();
}

function parseMojeek(html) {
  const blocks = [
    ...html.matchAll(/<li\b[^>]*>[\s\S]*?<\/li>/gi)
  ];

  const results = [];

  for (const block of blocks) {
    const content = block[0];

    const urlMatch = content.match(
      /<a\b[^>]*class=["'][^"']*\bob\b[^"']*["'][^>]*href=["']([^"']+)["']/i
    );

    const titleMatch = content.match(
      /<h2\b[^>]*>\s*<a\b[^>]*>([\s\S]*?)<\/a>/i
    );

    const descriptionMatch = content.match(
      /<p\b[^>]*class=["'][^"']*\bs\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i
    );

    if (urlMatch && titleMatch) {
      results.push({
        title: decodeHTML(titleMatch[1]),
        url: decodeHTML(urlMatch[1]),
        description: descriptionMatch
          ? decodeHTML(descriptionMatch[1])
          : ""
      });
    }
  }

  return results;
}

function parseDuckDuckGo(html) {
  const links = [
    ...html.matchAll(
      /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi
    )
  ];

  const snippets = [
    ...html.matchAll(
      /<(?:a|td)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|td)>/gi
    )
  ];

  return links.slice(0, 10).map((match, index) => {
    let resultURL = decodeHTML(match[1]);

    try {
      const parsed = new URL(resultURL, "https://duckduckgo.com");

      if (parsed.searchParams.has("uddg")) {
        resultURL = parsed.searchParams.get("uddg");
      } else {
        resultURL = parsed.href;
      }
    } catch {
      resultURL = "";
    }

    return {
      title: decodeHTML(match[2]),
      url: resultURL,
      description: snippets[index]
        ? decodeHTML(snippets[index][1])
        : ""
    };
  }).filter(item => item.title && item.url);
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    if (url.pathname !== "/search") {
      return new Response(JSON.stringify({
        engine: "OPEN-SCOPE",
        status: "online",
        providers: ["Mojeek", "DuckDuckGo"],
        search_endpoint: "/search?q=your-search"
      }), { headers });
    }

    const query = url.searchParams.get("q");

    if (!query || !query.trim()) {
      return new Response(JSON.stringify({
        error: "Please enter a search query."
      }), { status: 400, headers });
    }

    const searchURL =
      "https://www.mojeek.com/search?q=" +
      encodeURIComponent(query);

    try {
      const response = await fetch(searchURL, {
        headers: {
          "User-Agent": "Mozilla/5.0",
          "Accept": "text/html"
        },
        signal: AbortSignal.timeout(12000)
      });

      if (response.ok) {
        const html = await response.text();
        const results = parseMojeek(html).slice(0, 10);

        if (results.length > 0) {
          return new Response(JSON.stringify({
            engine: "OPEN-SCOPE",
            provider: "Mojeek",
            query,
            count: results.length,
            results
          }), { headers });
        }
      }
    } catch (error) {
      // Try the backup provider.
    }

    try {
      const response = await fetch(
        "https://html.duckduckgo.com/html/",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "Mozilla/5.0",
            "Referer": "https://html.duckduckgo.com/",
            "Accept": "text/html"
          },
          body: new URLSearchParams({ q: query }).toString(),
          signal: AbortSignal.timeout(12000)
        }
      );

      if (response.ok) {
        const html = await response.text();
        const results = parseDuckDuckGo(html).slice(0, 10);

        if (results.length > 0) {
          return new Response(JSON.stringify({
            engine: "OPEN-SCOPE",
            provider: "DuckDuckGo",
            query,
            count: results.length,
            results
          }), { headers });
        }

        return new Response(JSON.stringify({
          engine: "OPEN-SCOPE",
          error: "The search provider responded, but no results could be parsed.",
          provider: "DuckDuckGo",
          html_length: html.length,
          html_preview: html.slice(0, 500)
        }), { status: 502, headers });
      }

      return new Response(JSON.stringify({
        engine: "OPEN-SCOPE",
        error: "Both search providers failed to return usable results.",
        provider_status: response.status
      }), { status: 502, headers });

    } catch (error) {
      return new Response(JSON.stringify({
        engine: "OPEN-SCOPE",
        error: "Search providers could not be reached.",
        details: error.message
      }), { status: 502, headers });
    }
  }
};



