
const EXPECTED_TABLES = [
  "accounts",
  "email_login_challenges",
  "account_sessions",
  "account_preferences",
  "search_history",
  "saved_searches",
  "download_records",
  "subscriptions"
];

const EXPECTED_INDEXES = [
  "idx_email_challenges_account_expiry",
  "idx_sessions_account_expiry",
  "idx_history_account_time",
  "idx_saved_searches_account_updated",
  "idx_download_records_account_time",
  "idx_subscriptions_account_status"
];

const ALLOWED_ORIGIN =
  "https://damp-moon-e60a.juanrdelgado8.workers.dev";

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (origin && origin !== ALLOWED_ORIGIN) {
      return response({ error: "Origin not allowed." }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    if (request.method !== "GET") {
      return response({ error: "Method not allowed." }, 405);
    }

    if (url.pathname === "/" || url.pathname === "/health") {
      if (!env.DB) {
        return response({
          service: "OPEN-SCOPE Accounts",
          status: "configuration_error",
          error: "The D1 database binding DB is not configured."
        }, 503);
      }

      try {
        const rows = await env.DB.prepare(
          "SELECT name, type FROM sqlite_master WHERE type IN ('table', 'index') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type, name"
        ).all();

        const objects = rows.results || [];
        const tables = objects
          .filter(item => item.type === "table")
          .map(item => item.name);

        const indexes = objects
          .filter(item => item.type === "index")
          .map(item => item.name);

        const missingTables = EXPECTED_TABLES.filter(
          name => !tables.includes(name)
        );

        const missingIndexes = EXPECTED_INDEXES.filter(
          name => !indexes.includes(name)
        );

        const ready =
          missingTables.length === 0 &&
          missingIndexes.length === 0;

        return response({
          service: "OPEN-SCOPE Accounts",
          status: ready ? "online" : "database_schema_incomplete",
          database_connected: true,
          expected_tables: EXPECTED_TABLES.length,
          found_expected_tables:
            EXPECTED_TABLES.length - missingTables.length,
          expected_indexes: EXPECTED_INDEXES.length,
          found_expected_indexes:
            EXPECTED_INDEXES.length - missingIndexes.length,
          missing_tables: missingTables,
          missing_indexes: missingIndexes,
          authentication: "not_implemented"
        }, ready ? 200 : 503);

      } catch (error) {
        return response({
          service: "OPEN-SCOPE Accounts",
          status: "database_error",
          database_connected: false,
          error: "The account database could not be queried."
        }, 503);
      }
    }

    return response({
      service: "OPEN-SCOPE Accounts",
      error: "Not found."
    }, 404);
  }
};
