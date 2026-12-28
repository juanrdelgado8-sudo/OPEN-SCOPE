
# OPEN-SCOPE

### SEARCH FREELY. EXPLORE OPENLY.

**You are not the product. Our service is.**

OPEN-SCOPE is a privacy-conscious, multi-category search engine project designed to help people explore information across the internet while maintaining control over their personal data.

Our goal is to build an open, accessible search platform with transparent privacy practices, optional accounts, and a sustainable business model that does not depend on selling personal information.

---

## 1. Live Project

**Website**

https://damp-moon-e60a.juanrdelgado8.workers.dev

**Search API**

https://open-scope-search.juanrdelgado8.workers.dev

**Search API endpoint example**

https://open-scope-search.juanrdelgado8.workers.dev/search?q=freedom

The website and search API are deployed separately using Cloudflare Workers.

The search API has returned JSON search results in direct endpoint testing. The website's search-form integration remains under development and requires further testing.

---

## 2. Search Categories

OPEN-SCOPE is being developed toward a multi-category search experience.

Planned categories include:

- Web Search
- News
- Images
- Videos
- Research
- Legal

**Current status:** The website displays the category navigation. Web Search is the initial category. The remaining categories are planned features and are not yet fully implemented.

---

## 3. Current Architecture

OPEN-SCOPE uses separate services for its website and search backend.

### Website service

- Platform: Cloudflare Workers
- Worker: `damp-moon-e60a`
- Configuration: `wrangler.site.toml`
- Main website file: `index.html`

### Search service

- Platform: Cloudflare Workers
- Worker: `open-scope-search`
- Configuration: `wrangler.toml`
- Main search implementation: `src/index.js`
- Search providers: Mojeek primary, DuckDuckGo fallback

### Deployment

GitHub Actions is used to automate deployments.

The website and search backend have separate deployment workflows so that their configurations can be maintained independently.

---

## 4. Privacy and Account Foundation

The account and privacy foundation is being designed before authentication and personal-data collection are activated.

The project includes these foundation documents:

- `database/migrations/0001_account_foundation.sql`
- `docs/ACCOUNT_PRIVACY_BILLING.md`

The database migration defines the proposed structure for:

- User accounts
- Email sign-in and verification challenges
- Authenticated sessions
- Account privacy preferences
- Private search history
- Saved searches
- Download records
- Subscription metadata

**Important:** The migration creates database structure only. It has not, by itself, activated accounts, authentication, payment processing, or data collection.

---

## 5. Account Features Planned

OPEN-SCOPE is designed to support optional email-based accounts.

Planned account features include:

- Verified email sign-in
- Private user profiles
- Access across devices
- Searchable browsing history
- Saved searches
- Personal download library
- Account and privacy settings
- Subscription management

Each account's private information must remain isolated from other users.

---

## 6. Search History and Privacy Controls

Privacy is a foundational requirement.

The planned privacy controls include:

- Search history saving disabled by default.
- Download recording disabled by default.
- Users can choose whether to enable either feature.
- Users can clear saved search history.
- Users can manage their saved searches and download records.
- Users can request deletion of their OPEN-SCOPE account data.

The planned full deletion process will address data controlled by OPEN-SCOPE, subject to applicable retention and security requirements.

OPEN-SCOPE cannot erase records independently maintained by external search providers, browser history, device storage, or unrelated third-party systems.

---

## 7. Download Library

The planned Download Library will organize records for:

- Images
- Videos
- Documents
- Other supported downloads

Users will be able to search and browse their download records.

A download record is not the downloaded file itself. Actual files are saved to the device's chosen download location.

OPEN-SCOPE will not silently control or delete files from a user's device.

Cloud storage, if introduced, will require a separate, explicit user choice.

---

## 8. Search Provider Transparency

Search requests may be processed by external search providers.

Those providers may receive the search queries needed to return results.

OPEN-SCOPE will explain this relationship clearly rather than suggesting that searches are invisible to every external service.

The long-term goal is to minimize unnecessary data collection and avoid building advertising profiles from users' searches.

---

## 9. Business Model

OPEN-SCOPE is intended to support itself through transparent services rather than selling users' personal information.

Planned revenue sources include:

- Contextual, non-profiled advertising
- Clearly identified sponsored listings
- Optional premium memberships
- Business and institutional subscriptions
- Paid API access

Sponsored results must be clearly distinguishable from ordinary search results.

Payment processing will be handled by a secure payment provider. OPEN-SCOPE should retain only the minimum customer and subscription references needed to manage paid services, not payment-card details.

---

## 10. Security Requirements

The account system must be designed with security as a priority.

Requirements include:

- Secure email verification
- Hashed authentication tokens
- Expiring and revocable sessions
- Secure, HttpOnly, SameSite cookies
- Cross-site request forgery protections
- Rate limiting
- Account-specific database access
- Server-side authorization
- Secure handling of payment-provider webhooks
- Secrets stored outside public source code

The server must determine the authenticated account identity. It must never trust a user-supplied account ID as proof of authorization.

---

## 11. Development Roadmap

### Phase 1 — Search foundation

- Establish the website.
- Deploy the search backend.
- Connect the website search form to the API.
- Verify search results and error handling.

### Phase 2 — Account and privacy foundation

- Review and test the database migration.
- Configure the database.
- Implement secure email authentication.
- Implement account privacy settings.
- Implement private search history and saved searches.

### Phase 3 — Download Library

- Build the download directory.
- Organize image, video, and document records.
- Add search and management controls.
- Preserve the distinction between download records and actual device files.

### Phase 4 — Expanded search

- Develop image search.
- Develop video search.
- Develop news search.
- Develop research search.
- Develop legal search.

### Phase 5 — Business services

- Introduce optional premium memberships.
- Develop business and institutional subscriptions.
- Develop paid API access.
- Add clearly labeled contextual advertising and sponsored listings.

### Phase 6 — Security and public release

- Conduct security testing.
- Test account isolation.
- Test privacy and deletion controls.
- Review third-party provider disclosures.
- Prepare public documentation and release procedures.

Features will be identified as implemented only after they have been built and tested.

---

## 12. Repository Structure

```text
OPEN-SCOPE/
├── .assetsignore
├── .github/
│   └── workflows/
│       ├── deploy.yml
│       ├── deploy-site.yml
│       └── deploy-pages.yml
├── database/
│   └── migrations/
│       └── 0001_account_foundation.sql
├── docs/
│   └── ACCOUNT_PRIVACY_BILLING.md
├── src/
│   └── index.js
├── a_polished_cinematic_high_detail_web_search_home.png
├── index.html
├── README.md
├── wrangler.site.toml
└── wrangler.toml
```

---

## 13. Project Principles

OPEN-SCOPE is being developed around these principles:

1. Privacy by design.
2. Transparency about search providers.
3. User control over personal information.
4. Private and secure accounts.
5. No sale of personal search histories.
6. Clearly labeled sponsored content.
7. Accessible search across multiple categories.
8. Honest communication about implemented and planned features.

---

## 14. License

License: Apache License 2.0.

See the `LICENSE` file in the repository for the complete license terms.

---

**OPEN-SCOPE**

*SEARCH FREELY. EXPLORE OPENLY.*

**You are not the product. Our service is.**
