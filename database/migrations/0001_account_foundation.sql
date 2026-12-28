
-- OPEN-SCOPE
-- Account, privacy, search history, download records, and billing foundation.
-- Cloudflare D1 / SQLite migration.
--
-- IMPORTANT:
-- This migration creates the database structure only.
-- It does not activate authentication, payments, or data collection.

PRAGMA foreign_keys = ON;

-- 1. User accounts
CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY NOT NULL,
    email TEXT NOT NULL,
    email_normalized TEXT NOT NULL UNIQUE,
    email_verified_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    disabled_at INTEGER
);

-- 2. Secure email sign-in and verification challenges
-- Only token hashes are stored, never the original tokens.
CREATE TABLE IF NOT EXISTS email_login_challenges (
    id TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL
        REFERENCES accounts(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL
        CHECK (purpose IN ('sign_in', 'verify_email', 'change_email')),
    token_hash TEXT NOT NULL UNIQUE,
    target_email TEXT,
    expires_at INTEGER NOT NULL,
    consumed_at INTEGER,
    failed_attempts INTEGER NOT NULL DEFAULT 0
        CHECK (failed_attempts >= 0),
    created_at INTEGER NOT NULL
);

-- 3. Authenticated account sessions
CREATE TABLE IF NOT EXISTS account_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL
        REFERENCES accounts(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    last_seen_at INTEGER,
    revoked_at INTEGER,
    user_agent_summary TEXT,
    CHECK (expires_at > created_at)
);

-- 4. User privacy and account preferences
-- Both history saving and download recording require opt-in.
CREATE TABLE IF NOT EXISTS account_preferences (
    account_id TEXT PRIMARY KEY NOT NULL
        REFERENCES accounts(id) ON DELETE CASCADE,
    save_search_history INTEGER NOT NULL DEFAULT 0
        CHECK (save_search_history IN (0, 1)),
    record_downloads INTEGER NOT NULL DEFAULT 0
        CHECK (record_downloads IN (0, 1)),
    updated_at INTEGER NOT NULL
);

-- 5. Private search history
CREATE TABLE IF NOT EXISTS search_history (
    id TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL
        REFERENCES accounts(id) ON DELETE CASCADE,
    query_text TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'web',
    searched_at INTEGER NOT NULL
);

-- 6. User-saved searches
CREATE TABLE IF NOT EXISTS saved_searches (
    id TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL
        REFERENCES accounts(id) ON DELETE CASCADE,
    title TEXT,
    query_text TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'web',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

-- 7. Private download directory records
-- These are metadata records, not copies of device files.
CREATE TABLE IF NOT EXISTS download_records (
    id TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL
        REFERENCES accounts(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    media_type TEXT NOT NULL
        CHECK (media_type IN ('image', 'video', 'document', 'other')),
    source_url TEXT,
    downloaded_at INTEGER NOT NULL,
    device_location_label TEXT,
    created_at INTEGER NOT NULL
);

-- 8. Subscription metadata
-- Payment card details must remain with the payment provider.
CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL
        REFERENCES accounts(id) ON DELETE CASCADE,
    payment_provider TEXT NOT NULL,
    provider_customer_id TEXT,
    provider_subscription_id TEXT UNIQUE,
    plan_code TEXT NOT NULL,
    status TEXT NOT NULL,
    current_period_end INTEGER,
    cancel_at_period_end INTEGER NOT NULL DEFAULT 0
        CHECK (cancel_at_period_end IN (0, 1)),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

-- 9. Indexes for account-specific lookups
CREATE INDEX IF NOT EXISTS idx_email_challenges_account_expiry
    ON email_login_challenges(account_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_sessions_account_expiry
    ON account_sessions(account_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_history_account_time
    ON search_history(account_id, searched_at DESC);

CREATE INDEX IF NOT EXISTS idx_saved_searches_account_updated
    ON saved_searches(account_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_download_records_account_time
    ON download_records(account_id, downloaded_at DESC);

CREATE INDEX IF NOT EXISTS idx_subscriptions_account_status
    ON subscriptions(account_id, status);
