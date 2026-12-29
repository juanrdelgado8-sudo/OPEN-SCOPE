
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

function normalizeResult(item) {
  if (!item || typeof item !== "object") return null;

  const title = String(item.title || "").trim();
  const description = String(item.desc || "").trim();

  try {
    const parsed = new URL(String(item.url || ""));

    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }

    if (!title) return null;

    return {
      title,
      url: parsed.href,
      description
    };
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env) {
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
        provider: "Mojeek Search API",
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

    const apiKey = env.MOJEEK_API_KEY;

    if (!apiKey) {
      return jsonResponse({
        engine: "OPEN-SCOPE",
        error: "Search API configuration is incomplete.",
        details: "The MOJEEK_API_KEY secret has not been configured."
      }, 503);
    }

    const apiURL = new URL("https://api.mojeek.com/search");

    apiURL.searchParams.set("api_key", apiKey);
    apiURL.searchParams.set("q", query);
    apiURL.searchParams.set("fmt", "json");
    apiURL.searchParams.set("t", "10");
    apiURL.searchParams.set("safe", "0");
    apiURL.searchParams.set("lb", "EN");
    apiURL.searchParams.set("lbb", "100");
    apiURL.searchParams.set("rb", "US");
    apiURL.searchParams.set("rbb", "10");

    try {
      const response = await fetch(apiURL.toString(), {
        method: "GET",
        headers: {
          "Accept": "application/json"
        },
        signal: AbortSignal.timeout(15000)
      });

      const rawBody = await response.text();

      let data;

      try {
        data = JSON.parse(rawBody);
      } catch {
        return jsonResponse({
          engine: "OPEN-SCOPE",
          error: "The search provider returned an unreadable response.",
          provider: "Mojeek"
        }, 502);
      }

      const providerResponse = data && data.response;

      if (!providerResponse) {
        return jsonResponse({
          engine: "OPEN-SCOPE",
          error: "The search provider returned an unexpected response.",
          provider: "Mojeek"
        }, 502);
      }

      if (providerResponse.status !== "OK") {
        return jsonResponse({
          engine: "OPEN-SCOPE",
          error: "The search provider could not complete the request.",
          provider: "Mojeek",
          provider_message: String(providerResponse.status || "Unknown API error")
        }, 502);
      }

      const results = Array.isArray(providerResponse.results)
        ? providerResponse.results
            .map(normalizeResult)
            .filter(Boolean)
            .slice(0, 10)
        : [];

      return jsonResponse({
        engine: "OPEN-SCOPE",
        provider: "Mojeek",
        query,
        count: results.length,
        total_results: providerResponse.head?.results ?? null,
        results
      });

    } catch (error) {
      return jsonResponse({
        engine: "OPEN-SCOPE",
        error: "The search provider could not be reached.",
        provider: "Mojeek",
        details: error.name === "TimeoutError"
          ? "The search request timed out."
          : "A network error occurred."
      }, 502);
    }
  }
};



