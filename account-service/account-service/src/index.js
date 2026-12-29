
const ALLOWED_ORIGIN =
  "https://damp-moon-e60a.juanrdelgado8.workers.dev";

const COOKIE_NAME = "__Host-os_session";
const CODE_LIFETIME_SECONDS = 600;
const SESSION_LIFETIME_SECONDS = 30 * 24 * 60 * 60;
const MAX_CODE_REQUESTS_PER_HOUR = 3;
const MAX_CODE_ATTEMPTS = 5;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
      ...extraHeaders
    }
  });
}

function cookieHeader(token, maxAge) {
  return `${COOKIE_NAME}=${token}; Max-Age=${maxAge}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

function getCookie(request, name) {
  const cookies = request.headers.get("Cookie") || "";
  for (const item of cookies.split(";")) {
    const parts = item.trim().split("=");
    if (parts.shift() === name) return parts.join("=");
  }
  return null;
}

function randomToken(bytes = 32) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return btoa(String.fromCharCode(...data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
}

function randomCode() {
  const data = new Uint32Array(1);
  const limit = Math.floor(4294967296 / 1000000) * 1000000;
  let number;
  do {
    crypto.getRandomValues(data);
    number = data[0];
  } while (number >= limit);
  return String(number % 1000000).padStart(6, "0");
}

async function hashToken(value, pepper) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pepper),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value)
  );

  return Array.from(new Uint8Array(signature))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

function validEmail(email) {
  return typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sameValue(a, b) {
  if (typeof a !== "string" || typeof b !== "string" ||
      a.length !== b.length) return false;

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

async function sendLoginEmail(env, email, code) {
  if (!env.RESEND_API_KEY) {
    throw new Error("Email service is not configured.");
  }

  const sender =
    env.RESEND_FROM_EMAIL || "OPEN-SCOPE <onboarding@resend.dev>";

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: sender,
      to: [email],
      subject: "Your OPEN-SCOPE sign-in code",
      text:
        `Your OPEN-SCOPE sign-in code is ${code}.\n\n` +
        "This code expires in 10 minutes. If you did not request it, " +
        "you can ignore this email.",
      html:
        `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">` +
        `<h2>OPEN-SCOPE sign-in</h2>` +
        `<p>Your verification code is:</p>` +
        `<p style="font-size:32px;font-weight:bold;letter-spacing:8px">${code}</p>` +
        `<p>This code expires in 10 minutes.</p>` +
        `<p>If you did not request this code, you can ignore this email.</p>` +
        `</div>`
    })
  });

  if (!response.ok) {
    throw new Error("Email delivery failed.");
  }
}

async function requestCode(request, env) {
  if (!env.RESEND_API_KEY || !env.AUTH_TOKEN_PEPPER ||
      env.AUTH_TOKEN_PEPPER.length < 32) {
    return json({
      error: "Account authentication is not fully configured."
    }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const email = typeof body.email === "string"
    ? body.email.trim()
    : "";

  if (!validEmail(email)) {
    return json({ error: "Enter a valid email address." }, 400);
  }

  const normalizedEmail = email.toLowerCase();
  const now = Math.floor(Date.now() / 1000);

  try {
    await env.DB.prepare(`
      INSERT INTO accounts
        (id, email, email_normalized, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(email_normalized) DO NOTHING
    `).bind(
      crypto.randomUUID(),
      email,
      normalizedEmail,
      now,
      now
    ).run();

    const account = await env.DB.prepare(`
      SELECT id, disabled_at
      FROM accounts
      WHERE email_normalized = ?
    `).bind(normalizedEmail).first();

    if (!account || account.disabled_at !== null) {
      return json({
        message: "If this address can receive a sign-in code, one will be sent."
      });
    }

    const recent = await env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM email_login_challenges
      WHERE account_id = ?
        AND purpose = 'sign_in'
        AND created_at > ?
    `).bind(account.id, now - 3600).first();

    if (Number(recent?.total || 0) >= MAX_CODE_REQUESTS_PER_HOUR) {
      return json({
        message: "If this address can receive a sign-in code, one will be sent."
      });
    }

    await env.DB.prepare(`
      DELETE FROM email_login_challenges
      WHERE account_id = ?
        AND purpose = 'sign_in'
        AND (consumed_at IS NOT NULL OR expires_at <= ?)
    `).bind(account.id, now).run();

    const code = randomCode();
    const challengeId = crypto.randomUUID();
    const tokenHash = await hashToken(
      `${challengeId}:sign_in:${code}`,
      env.AUTH_TOKEN_PEPPER
    );

    await env.DB.prepare(`
      INSERT INTO email_login_challenges
        (id, account_id, purpose, token_hash, target_email,
         expires_at, created_at)
      VALUES (?, ?, 'sign_in', ?, ?, ?, ?)
    `).bind(
      challengeId,
      account.id,
      tokenHash,
      normalizedEmail,
      now + CODE_LIFETIME_SECONDS,
      now
    ).run();

    try {
      await sendLoginEmail(env, email, code);
    } catch {
      await env.DB.prepare(`
        DELETE FROM email_login_challenges WHERE id = ?
      `).bind(challengeId).run();

      return json({
        error: "We could not send the sign-in email. Please try again."
      }, 503);
    }

    return json({
      message: "If this address can receive a sign-in code, one will be sent."
    });

  } catch {
    return json({ error: "The sign-in request could not be completed." }, 500);
  }
}

async function verifyCode(request, env) {
  if (!env.AUTH_TOKEN_PEPPER ||
      env.AUTH_TOKEN_PEPPER.length < 32) {
    return json({
      error: "Account authentication is not fully configured."
    }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const email = typeof body.email === "string"
    ? body.email.trim().toLowerCase()
    : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";

  if (!validEmail(email) || !/^\d{6}$/.test(code)) {
    return json({ error: "The code is invalid or expired." }, 400);
  }

  const now = Math.floor(Date.now() / 1000);

  try {
    const account = await env.DB.prepare(`
      SELECT id, disabled_at
      FROM accounts
      WHERE email_normalized = ?
    `).bind(email).first();

    if (!account || account.disabled_at !== null) {
      return json({ error: "The code is invalid or expired." }, 400);
    }

    const challenge = await env.DB.prepare(`
      SELECT id, token_hash, expires_at, failed_attempts
      FROM email_login_challenges
      WHERE account_id = ?
        AND purpose = 'sign_in'
        AND target_email = ?
        AND consumed_at IS NULL
        AND expires_at > ?
      ORDER BY created_at DESC
      LIMIT 1
    `).bind(account.id, email, now).first();

    if (!challenge ||
        Number(challenge.failed_attempts) >= MAX_CODE_ATTEMPTS) {
      return json({ error: "The code is invalid or expired." }, 400);
    }

    const suppliedHash = await hashToken(
      `${challenge.id}:sign_in:${code}`,
      env.AUTH_TOKEN_PEPPER
    );

    if (!sameValue(suppliedHash, challenge.token_hash)) {
      await env.DB.prepare(`
        UPDATE email_login_challenges
        SET failed_attempts = failed_attempts + 1
        WHERE id = ?
          AND consumed_at IS NULL
          AND failed_attempts < ?
      `).bind(challenge.id, MAX_CODE_ATTEMPTS).run();

      return json({ error: "The code is invalid or expired." }, 400);
    }

    const consumed = await env.DB.prepare(`
      UPDATE email_login_challenges
      SET consumed_at = ?
      WHERE id = ?
        AND consumed_at IS NULL
        AND expires_at > ?
        AND failed_attempts < ?
    `).bind(
      now,
      challenge.id,
      now,
      MAX_CODE_ATTEMPTS
    ).run();

    if (!consumed.meta || consumed.meta.changes !== 1) {
      return json({ error: "The code is invalid or expired." }, 400);
    }

    await env.DB.prepare(`
      UPDATE accounts
      SET email_verified_at = COALESCE(email_verified_at, ?),
          updated_at = ?
      WHERE id = ?
    `).bind(now, now, account.id).run();

    await env.DB.prepare(`
      INSERT INTO account_preferences (account_id, updated_at)
      VALUES (?, ?)
      ON CONFLICT(account_id) DO NOTHING
    `).bind(account.id, now).run();

    const sessionToken = randomToken(32);
    const sessionHash = await hashToken(
      `session:${sessionToken}`,
      env.AUTH_TOKEN_PEPPER
    );

    const sessionId = crypto.randomUUID();
    const userAgent = (request.headers.get("User-Agent") || "")
      .slice(0, 200);

    await env.DB.prepare(`
      INSERT INTO account_sessions
        (id, account_id, token_hash, created_at, expires_at,
         last_seen_at, user_agent_summary)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(
      sessionId,
      account.id,
      sessionHash,
      now,
      now + SESSION_LIFETIME_SECONDS,
      now,
      userAgent
    ).run();

    return json({
      authenticated: true,
      message: "You are signed in."
    }, 200, {
      "Set-Cookie": cookieHeader(
        sessionToken,
        SESSION_LIFETIME_SECONDS
      )
    });

  } catch {
    return json({ error: "Sign-in could not be completed." }, 500);
  }
}

async function currentSession(request, env) {
  if (!env.AUTH_TOKEN_PEPPER ||
      env.AUTH_TOKEN_PEPPER.length < 32) {
    return json({ authenticated: false }, 503);
  }

  const token = getCookie(request, COOKIE_NAME);
  if (!token) {
    return json({ authenticated: false });
  }

  try {
    const tokenHash = await hashToken(
      `session:${token}`,
      env.AUTH_TOKEN_PEPPER
    );
    const now = Math.floor(Date.now() / 1000);

    const session = await env.DB.prepare(`
      SELECT
        s.id AS session_id,
        s.account_id,
        s.expires_at,
        a.email,
        a.email_verified_at
      FROM account_sessions s
      JOIN accounts a ON a.id = s.account_id
      WHERE s.token_hash = ?
        AND s.revoked_at IS NULL
        AND s.expires_at > ?
        AND a.disabled_at IS NULL
      LIMIT 1
    `).bind(tokenHash, now).first();

    if (!session) {
      return json({ authenticated: false }, 401, {
        "Set-Cookie": cookieHeader("", 0)
      });
    }

    await env.DB.prepare(`
      UPDATE account_sessions
      SET last_seen_at = ?
      WHERE id = ?
    `).bind(now, session.session_id).run();

    const preferences = await env.DB.prepare(`
      SELECT save_search_history, record_downloads
      FROM account_preferences
      WHERE account_id = ?
    `).bind(session.account_id).first();

    return json({
      authenticated: true,
      account: {
        email: session.email,
        email_verified: session.email_verified_at !== null,
        preferences: {
          save_search_history:
            Boolean(preferences?.save_search_history),
          record_downloads:
            Boolean(preferences?.record_downloads)
        }
      }
    });

  } catch {
    return json({ error: "Session could not be checked." }, 500);
  }
}

async function logout(request, env) {
  const token = getCookie(request, COOKIE_NAME);

  try {
    if (token && env.AUTH_TOKEN_PEPPER &&
        env.AUTH_TOKEN_PEPPER.length >= 32) {
      const tokenHash = await hashToken(
        `session:${token}`,
        env.AUTH_TOKEN_PEPPER
      );

      const now = Math.floor(Date.now() / 1000);

      await env.DB.prepare(`
        UPDATE account_sessions
        SET revoked_at = ?
        WHERE token_hash = ?
          AND revoked_at IS NULL
      `).bind(now, tokenHash).run();
    }

    return json({
      authenticated: false,
      message: "You have been signed out."
    }, 200, {
      "Set-Cookie": cookieHeader("", 0)
    });

  } catch {
    return json({ error: "Sign-out could not be completed." }, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (origin && origin !== ALLOWED_ORIGIN) {
      return json({ error: "Origin not allowed." }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
          "Access-Control-Allow-Credentials": "true",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    if (!env.DB) {
      return json({ error: "Account database is unavailable." }, 503);
    }

    if (request.method === "POST" &&
        url.pathname === "/auth/request-code") {
      return requestCode(request, env);
    }

    if (request.method === "POST" &&
        url.pathname === "/auth/verify-code") {
      return verifyCode(request, env);
    }

    if (request.method === "GET" &&
        url.pathname === "/auth/me") {
      return currentSession(request, env);
    }

    if (request.method === "POST" &&
        url.pathname === "/auth/logout") {
      return logout(request, env);
    }

    if (request.method === "GET" &&
        (url.pathname === "/" || url.pathname === "/health")) {
      try {
        const result = await env.DB.prepare(`
          SELECT name, type
          FROM sqlite_master
          WHERE type IN ('table', 'index')
            AND name NOT LIKE 'sqlite_%'
            AND name NOT LIKE '_cf_%'
        `).all();

        const objects = result.results || [];
        const tables = objects
          .filter(item => item.type === "table")
          .map(item => item.name);
        const indexes = objects
          .filter(item => item.type === "index")
          .map(item => item.name);

        const expectedTables = [
          "accounts",
          "email_login_challenges",
          "account_sessions",
          "account_preferences",
          "search_history",
          "saved_searches",
          "download_records",
          "subscriptions"
        ];

        const expectedIndexes = [
          "idx_email_challenges_account_expiry",
          "idx_sessions_account_expiry",
          "idx_history_account_time",
          "idx_saved_searches_account_updated",
          "idx_download_records_account_time",
          "idx_subscriptions_account_status"
        ];

        const missingTables =
          expectedTables.filter(name => !tables.includes(name));
        const missingIndexes =
          expectedIndexes.filter(name => !indexes.includes(name));

        const ready =
          missingTables.length === 0 &&
          missingIndexes.length === 0;

        return json({
          service: "OPEN-SCOPE Accounts",
          status: ready ? "online" : "database_schema_incomplete",
          database_connected: true,
          expected_tables: expectedTables.length,
          found_expected_tables:
            expectedTables.length - missingTables.length,
          expected_indexes: expectedIndexes.length,
          found_expected_indexes:
            expectedIndexes.length - missingIndexes.length,
          missing_tables: missingTables,
          missing_indexes: missingIndexes,
          authentication: "email_code_sessions"
        }, ready ? 200 : 503);

      } catch {
        return json({
          service: "OPEN-SCOPE Accounts",
          status: "database_error"
        }, 503);
      }
    }

    return json({ error: "Not found." }, 404);
  }
};
