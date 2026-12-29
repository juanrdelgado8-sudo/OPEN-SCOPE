
function decodeHTML(value = "") {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_, code) =>
      String.fromCodePoint(Number(code))
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code) =>
      String.fromCodePoint(parseInt(code, 16))
    )
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function getAttribute(attributes, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = attributes.match(
    new RegExp("\\b" + escaped + "\\s*=\\s*([\"'])(.*?)\\1", "i")
  );

  return match ? decodeHTML(match[2]) : "";
}

function hasClass(attributes, className) {
  const classes = getAttribute(attributes, "class");
  return classes.split(/\s+/).includes(className);
}

function normalizeResultURL(value, baseURL) {
  if (!value) return "";

  let result = decodeHTML(value);

  try {
    const parsed = new URL(result, baseURL);

    if (parsed.searchParams.has("uddg")) {
      result = parsed.searchParams.get("uddg");
    } else {
      result = parsed.href;
    }

    const finalURL = new URL(result);

    if (
      finalURL.protocol !== "http:" &&
      finalURL.protocol !== "https:"
    ) {
      return "";
    }

    return finalURL.href;
  } catch {
    return "";
  }
}

function extractAnchors(html) {
  const anchors = [];
  const expression = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;

  for (const match of html.matchAll(expression)) {
    anchors.push({
      attributes: match[1],
      content: match[2]
    });
  }

  return anchors;
}

function parseMojeek(html) {
  const results = [];
  const blocks = html.matchAll(
    /<li\b[^>]*>([\s\S]*?)<\/li>/gi
  );

  for (const block of blocks) {
    const content = block[1];
    const anchors = extractAnchors(content);

    let resultAnchor = null;

    for (const anchor of anchors) {
      if (hasClass(anchor.attributes, "ob")) {
        resultAnchor = anchor;
        break;
      }
    }

    if (!resultAnchor) continue;

    const url = normalizeResultURL(
      getAttribute(resultAnchor.attributes, "href"),
      "https://www.mojeek.com"
    );

    const titleMatch = content.match(
      /<h2\b[^>]*>([\s\S]*?)<\/h2>/i
    );

    const descriptionMatch = content.match(
      /<p\b[^>]*class\s*=\s*["'][^"']*\bs\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i
    );

    const title = titleMatch
      ? decodeHTML(titleMatch[1])
      : decodeHTML(resultAnchor.content);

    if (url && title) {
      results.push({
        title,
        url,
        description: descriptionMatch
          ? decodeHTML(descriptionMatch[1])
          : ""
      });
    }
  }

  return results;
}

function parseDuckDuckGo(html) {
  const results = [];
  const seen = new Set();
  const anchors = extractAnchors(html);

  for (const anchor of anchors) {
    if (!hasClass(anchor.attributes, "result__a")) {
      continue;
    }

    const url = normalizeResultURL(
      getAttribute(anchor.attributes, "href"),
      "https://html.duckduckgo.com"
    );

    const title = decodeHTML(anchor.content);

    if (!url || !title || seen.has(url)) {
      continue;
    }

    seen.add(url);

    results.push({
      title,
      url,
      description: ""
    });
  }

  // Try to associate descriptions with the matching result.
  const resultBlocks = html.matchAll(
    /<div\b([^>]*)>([\s\S]*?)<\/div>/gi
  );

  for (const block of resultBlocks) {
    const content = block[2];

    if (
      !/result__body|result__title|result__snippet/i.test(content)
    ) {
      continue;
    }

    const blockAnchors = extractAnchors(content);
    let resultURL = "";

    for (const anchor of blockAnchors) {
      if (hasClass(anchor.attributes, "result__a")) {
        resultURL = normalizeResultURL(
          getAttribute(anchor.attributes, "href"),
          "https://html.duckduckgo.com"
        );
        break;
      }
    }

    if (!resultURL) continue;

    const snippetMatch = content.match(
      /<(?:a|td|div|span)[^>]*class\s*=\s*["'][^"']*\bresult__snippet\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|td|div|span)>/i
    );

    if (snippetMatch) {
      const result = results.find(item => item.url === resultURL);

      if (result) {
        result.description = decodeHTML(snippetMatch[1]);
      }
    }
  }

  return results;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store"
    }
  });
}

async function fetchProvider(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(12000)
  });

  const html = await response.text();

  return {
    status: response.status,
    ok: response.ok,
    html
  };
}

function pageTitle(html) {
  const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeHTML(match[1]) : "Unknown response";
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        }
      });
    }

    if (request.method !== "GET") {
      return jsonResponse({
        engine: "OPEN-SCOPE",
        error: "Only GET requests are supported."
      }, 405);
    }

    if (url.pathname !== "/search") {
      return jsonResponse({
        engine: "OPEN-SCOPE",
        status: "online",
        providers: ["Mojeek", "DuckDuckGo"],
        search_endpoint: "/search?q=your-search"
      });
    }

    const query = (url.searchParams.get("q") || "").trim();

    if (!query) {
      return jsonResponse({
        engine: "OPEN-SCOPE",
        error: "Please enter a search query."
      }, 400);
    }

    if (query.length > 500) {
      return jsonResponse({
        engine: "OPEN-SCOPE",
        error: "Search queries must be 500 characters or fewer."
      }, 400);
    }

    const diagnostics = [];

    // Primary provider: Mojeek.
    try {
      const mojeekURL =
        "https://www.mojeek.com/search?q=" +
        encodeURIComponent(query);

      const response = await fetchProvider(mojeekURL, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; OPEN-SCOPE/1.0)",
          "Accept": "text/html,application/xhtml+xml"
        }
      });

      if (response.ok) {
        const results = parseMojeek(response.html).slice(0, 10);

        if (results.length > 0) {
          return jsonResponse({
            engine: "OPEN-SCOPE",
            provider: "Mojeek",
            query,
            count: results.length,
            results
          });
        }

        diagnostics.push({
          provider: "Mojeek",
          status: response.status,
          page: pageTitle(response.html),
          message: "No recognizable search results were found."
        });
      } else {
        diagnostics.push({
          provider: "Mojeek",
          status: response.status,
          message: "Provider returned an unsuccessful response."
        });
      }
    } catch (error) {
      diagnostics.push({
        provider: "Mojeek",
        message: error.message
      });
    }

    // Backup provider: DuckDuckGo.
    try {
      const duckURL =
        "https://html.duckduckgo.com/html/?q=" +
        encodeURIComponent(query);

      const response = await fetchProvider(duckURL, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; OPEN-SCOPE/1.0)",
          "Accept": "text/html,application/xhtml+xml",
          "Referer": "https://html.duckduckgo.com/"
        }
      });

      if (response.ok) {
        const results = parseDuckDuckGo(response.html).slice(0, 10);

        if (results.length > 0) {
          return jsonResponse({
            engine: "OPEN-SCOPE",
            provider: "DuckDuckGo",
            query,
            count: results.length,
            results
          });
        }

        diagnostics.push({
          provider: "DuckDuckGo",
          status: response.status,
          page: pageTitle(response.html),
          html_length: response.html.length,
          message: "The provider responded, but no recognizable search results were found."
        });
      } else {
        diagnostics.push({
          provider: "DuckDuckGo",
          status: response.status,
          message: "Provider returned an unsuccessful response."
        });
      }
    } catch (error) {
      diagnostics.push({
        provider: "DuckDuckGo",
        message: error.message
      });
    }

    return jsonResponse({
      engine: "OPEN-SCOPE",
      error: "Search providers did not return usable results.",
      diagnostics
    }, 502);
  }
};



