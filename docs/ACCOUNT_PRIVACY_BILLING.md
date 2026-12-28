
# OPEN-SCOPE Account, Privacy, and Billing Architecture

**Project:** OPEN-SCOPE  
**Status:** Architecture foundation  
**Database:** Cloudflare D1 (SQLite)  
**Website:** Cloudflare Workers  

## 1. Purpose

This document defines the account, privacy, personal data, download directory, and billing architecture for OPEN-SCOPE.

The purpose is to provide private user accounts while minimizing personal data collection and protecting individual user information.

Official OPEN-SCOPE motto:

> You are not the product. Our service is.

This document describes the intended architecture. Features described as planned are not considered implemented merely because their database tables exist.

## 2. Account Registration and Sign-In

OPEN-SCOPE will use email-based accounts.

Planned functionality:

- Users register using an email address.
- Email ownership must be verified.
- Users can sign in using secure, time-limited email authentication links or codes.
- Users can access their private profiles from different devices.
- Users can sign out and revoke active sessions.
- Users can request account deletion.

Security requirements:

- Store normalized email addresses for account lookup.
- Never store original authentication tokens in the database.
- Store cryptographic hashes of authentication tokens.
- Give authentication challenges expiration times.
- Prevent authentication challenges from being reused.
- Limit repeated authentication attempts.
- Use secure, HttpOnly, SameSite session cookies.
- Apply CSRF protection to state-changing requests.
- Never trust an account ID supplied by the browser as proof of identity.

## 3. Private User Profiles

Every account must have its own private data boundary.

Account-specific information includes:

- Verified email address.
- Account preferences.
- Saved searches.
- Search history, if enabled.
- Download directory records, if enabled.
- Subscription status, if applicable.

A user must never be able to access another user's private records by changing a URL, account identifier, or browser request.

The authenticated server-side session determines which account may access data.

## 4. Search History and Privacy

Search history saving will be disabled by default.

Users may voluntarily enable it in Settings.

When enabled, OPEN-SCOPE may save:

- Search terms.
- Search category.
- Search date and time.

Users must have controls to:

- View their search history.
- Search or filter their history.
- Delete individual history entries.
- Clear all saved search history.
- Disable future history saving.

### Complete Personal Search Data Erasure

Provide a control labeled:

**Erase My History & Personal Search Data**

This action should delete the user's OPEN-SCOPE-controlled search history and saved searches associated with that account.

It should also address relevant OPEN-SCOPE-controlled caches, session artifacts, and backups according to the applicable retention and backup policies.

The deletion process must not affect another user's information.

The interface must clearly explain that OPEN-SCOPE cannot directly erase:

- Search-provider logs held by external providers.
- Browser history stored on the user's device.
- Files already downloaded to the device.
- Copies held by unrelated third-party services.

The deletion request and its completion status must be handled transparently.

## 5. Download Library and Directory

OPEN-SCOPE will include a Settings section called:

**Download Library / Directory**

The directory will organize records for:

- Images.
- Videos.
- Documents.
- Other downloaded files.

Planned functionality:

- Browse download records.
- Search the download directory.
- Filter by media type.
- Display filenames and download dates.
- Display the source URL when available.
- Remove individual download records.
- Clear the download directory records.

### Device Storage Separation

The download directory is an index of downloads, not automatic control over the device filesystem.

Actual browser downloads are saved to the device's chosen download location.

Deleting a directory record must not silently delete the actual device file.

Any future cloud-storage feature must be optional and require explicit user consent.

## 6. Search Provider Privacy

OPEN-SCOPE may use external search providers to retrieve search results.

Search queries sent to those providers may be visible to the providers under their own privacy policies.

The interface must not claim that searches are completely anonymous when an external provider receives the query.

Privacy requirements:

- Disclose the use of external search providers.
- Do not send account email addresses to search providers.
- Do not send private account identifiers with ordinary search requests unless strictly necessary.
- Do not use personal search histories for advertising profiles.
- Avoid unnecessary tracking and analytics.
- Keep provider integrations separate from account authentication.

## 7. Advertising and Business Model

OPEN-SCOPE is intended to support a privacy-conscious business model.

Potential revenue sources include:

- Contextual, non-profiled advertising.
- Clearly labeled sponsored listings.
- Optional premium memberships.
- Business and institutional subscriptions.
- Paid API access.

Advertising must not require building personal behavioral profiles.

Sponsored results must be clearly identified and distinguishable from ordinary search results.

The official motto remains:

> You are not the product. Our service is.

## 8. Billing and Subscription Privacy

Paid services may be introduced in a later development phase.

A secure third-party payment provider will handle payment processing.

OPEN-SCOPE should retain only the minimum information necessary to manage subscriptions, such as:

- Payment provider name.
- Provider customer reference.
- Provider subscription reference.
- Subscription plan.
- Subscription status.
- Billing period information.

OPEN-SCOPE must not store payment card numbers, security codes, or other sensitive payment credentials.

The verified email address may be used for billing communication when a user chooses a paid service.

Subscription changes must be verified through authenticated payment-provider webhooks.

Webhook signatures must be validated before subscription records are updated.

## 9. Database Architecture

The initial D1 migration is:

`database/migrations/0001_account_foundation.sql`

It establishes the following tables:

| Table | Purpose |
|---|---|
| accounts | User account records |
| email_login_challenges | Email authentication and verification |
| account_sessions | Authenticated sessions |
| account_preferences | Privacy preferences |
| search_history | Private search history |
| saved_searches | User-saved searches |
| download_records | Download directory metadata |
| subscriptions | Subscription metadata |

Every private record must be associated with the authenticated account.

Database queries must enforce account ownership.

Foreign-key relationships and appropriate indexes should be maintained.

## 10. Data Retention and Account Deletion

Users must have meaningful controls over their personal data.

The implementation must distinguish between:

1. Search history.
2. Saved searches.
3. Download directory records.
4. Actual device files.
5. Account information.
6. Subscription and billing records.

Deleting search history must not automatically delete download records.

Deleting download records must not automatically delete device files.

Account deletion must revoke active sessions and remove personal information according to the applicable legal, security, and payment-record retention requirements.

Any information that must legally be retained should be restricted and retained only as required.

Backup expiration and deletion procedures must be documented before production launch.

## 11. Application Security Requirements

Before account features are released, implement:

- Secure authentication.
- Verified email ownership.
- Expiring and revocable sessions.
- Secure cookie handling.
- CSRF protection.
- Input validation.
- Rate limiting.
- Account-level authorization checks.
- Safe error messages.
- Secure secret management.
- Auditability of administrative operations.
- Payment webhook verification.

Never place private API keys, authentication secrets, or payment credentials in public source files.

Production secrets must be configured through the appropriate secure Cloudflare settings.

## 12. Development and Deployment Phases

### Phase 1 — Database Foundation

- Create the initial D1 migration.
- Review the database schema.
- Document account and privacy architecture.
- Preserve existing search and website deployments.

### Phase 2 — Account Authentication

- Implement email registration.
- Implement email verification.
- Implement secure sign-in.
- Implement session management.
- Test account isolation.

### Phase 3 — Privacy Settings

- Implement search-history preferences.
- Implement searchable history.
- Implement saved-search management.
- Implement personal-data erasure controls.

### Phase 4 — Download Library

- Implement download records.
- Implement media-type organization.
- Implement searchable download history.
- Implement record deletion controls.

### Phase 5 — Billing and Memberships

- Select and configure a payment provider.
- Implement optional subscriptions.
- Validate payment webhooks.
- Implement subscription management.

### Phase 6 — Security and Production Review

- Test access isolation.
- Test deletion procedures.
- Test authentication security.
- Review privacy disclosures.
- Verify deployment configuration.
- Conduct production-readiness testing.

## 13. Current Implementation Status

The initial database migration has been committed to the repository.

The following are architectural plans and must not be represented as completed functionality until implemented and tested:

- User registration and authentication.
- Email verification.
- Private account profiles.
- Search-history management.
- Download Library interface.
- Personal-data erasure.
- Payment processing.
- Premium memberships.

The existing OPEN-SCOPE website and search services must remain operational throughout development.

---

**OPEN-SCOPE**

*You are not the product. Our service is.*
