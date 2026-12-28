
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
        provider: "DuckDuckGo",
        search_endpoint: "/search?q=your-search"
      }), { headers });
    }

    const query = url.searchParams.get("q");

    if (!query || !query.trim()) {
      return new Response(JSON.stringify({
        error: "Please enter a search query."
      }), { status: 400, headers });
    }

    try {
      const searchURL = "https://html.duckduckgo.com/html/";

const response = await fetch(searchURL, {
  method: "POST",
  headers: {
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": "Mozilla/5.0",
    "Referer": "https://html.duckduckgo.com/",
    "Sec-Fetch-Mode": "navigate"
  },
  body: new URLSearchParams({ q: query }).toString()
});
        "https://html.duckduckgo.com/html/?q=" +
        encodeURIComponent(query);

      const response = await fetch(searchURL, {
        headers: {
          "User-Agent": "Mozilla/5.0"
        }
      });

      if (!response.ok) {
        return new Response(JSON.stringify({
          engine: "OPEN-SCOPE",
          error: "Search provider returned an error.",
          provider_status: response.status
        }), { status: 502, headers });
      }

      const html = await response.text();

      const links = [
        ...html.matchAll(
          /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi
        )
      ];

      const snippets = [
        ...html.matchAll(
          /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<td[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/td>/gi
        )
      ];

      const results = links.slice(0, 10).map((match, index) => {
        let resultURL = decodeHTML(match[1]);

        try {
          const parsed = new URL(resultURL, "https://duckduckgo.com");

          if (parsed.searchParams.has("uddg")) {
            resultURL = parsed.searchParams.get("uddg");
          } else {
            resultURL = parsed.href;
          }
        } catch (error) {
          resultURL = "";
        }

        return {
          title: decodeHTML(match[2]),
          url: resultURL,
          description: snippets[index]
            ? decodeHTML(snippets[index][1] || snippets[index][2] || "")
            : ""
        };
      }).filter(item => item.title && item.url);

      return new Response(JSON.stringify({
        engine: "OPEN-SCOPE",
        provider: "DuckDuckGo",
        query: query,
        count: results.length,
        results: results
      }), { headers });

    } catch (error) {
      return new Response(JSON.stringify({
        engine: "OPEN-SCOPE",
        error: "Search request failed.",
        details: error.message
      }), { status: 500, headers });
    }
  }
};


