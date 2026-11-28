# MandiMitra: Product Requirements Document

*Farmer-to-buyer marketplace with bidding, price intelligence, and shared transport. Flutter app + website.*

> **This PRD is for a complete, production-grade product. It is not a demo, prototype, MVP mock-up, or portfolio exhibit.** Everything described here must work for real users, with real data, real emails, real push notifications, and real money flows wherever the product moves money. The product is demonstrable *because it is real*: anyone can sign up with Google or an email code and use every feature.

---

## 0. How the agent must work (read first)

1. **Never ask the owner questions.** When something is ambiguous, decide, then record the decision and reasoning in `/docs/DECISIONS.md`.
2. **This PRD guides; it does not dictate.** Where it names a goal, you own the implementation. Choose frameworks, libraries, structure, and patterns yourself, within the constraints stated here.
3. **UI/UX is out of scope for this PRD.** Follow any design preferences, design system, or workflow already in the owner's VibeKit or project files. If none exist, pick a clean, consistent, accessible approach and move on. Do not stall on design.
4. **The owner is not a developer.** Whenever a step needs the owner (creating an account, enabling a console setting, getting an API key, completing KYC), give exact numbered steps with **direct links**, say precisely what to click, copy, and paste, and say what success looks like. Collect all such steps into one ordered `/docs/SETUP_CHECKLIST.md` so the owner does them in one sitting instead of being interrupted repeatedly.
5. **Automate everything else:** schema, migrations, testing, debugging, CI/CD, deployment, monitoring, and backups. Verify your own work by running it. Never hand back code you have not exercised.
6. **Free tools only.** The Claude Code subscription is the owner's only paid tool. Services that charge only a percentage when money actually moves (payment gateways) are acceptable. Anything with a fixed fee (custom domain, Google Play registration, Apple Developer Program) must **not** be purchased by the build. List it as an optional owner decision, with the free path fully working in the meantime.
7. **Production mindset.** No mocks, no fake data, no placeholder screens, no "coming soon", no TODOs left in shipped code, no hard-coded credentials, and no feature that only works with seeded data. If something cannot be built fully for free, build the complete free version, document the limit honestly in `DECISIONS.md`, and make the upgrade path a configuration change.
8. Keep the repository clean, documented, and maintainable (Section 13).

---

## 1. What "complete product" means here

- Every feature works **end to end** with real users, real data, and real integrations. Emails are really sent (Brevo), pushes are really delivered (FCM), Google sign-in really works for any Google account, and payments run through a real gateway (test mode first, live by switching keys only) wherever the product handles money.
- **Production starts empty.** A brand-new customer (society, clinic, mess, college, and so on) can sign up on their own and become fully operational through self-service onboarding, with no help from the platform team and no database edits.
- Test fixtures and sample data exist **only** for automated tests and the staging environment. They never ship to production.
- Nothing is hard-coded: configuration lives in environment variables and in admin-editable settings.
- **Two environments**, staging and production, built and deployed by the same pipeline.
- Missing configuration never fails silently. A **system status page** for admins shows whether each integration (email, push, Google sign-in, payments, storage, scheduled jobs) is configured and healthy, and says exactly what is missing.
- The **public website is part of the product**: landing, pricing where relevant, help, legal pages, and the full web application for the roles that use it.
- Everything the product needs to be launched and operated is in scope. Anything the owner must do outside the codebase is in the setup checklist.

---
## 2. Product overview

Farmers often sell to middlemen at poor prices because they cannot see who is buying, what fair rates are, or how to get produce to market. Buyers struggle to find reliable supply, and transporters run half-empty trucks.

MandiMitra lets farmers **list produce, receive competitive bids from verified buyers, see fair price trends, close deals with protected payments, and share transport** to cut costs. The platform earns through a small commission and optional services.

**Success looks like:** a real farmer (or an FPO leader on a farmer's behalf) lists real produce, verified buyers bid in real time, a deal closes with payment protection, a transporter picks up a pooled load, and everyone is paid and rated, in the language they are comfortable with.

---

## 3. Users and roles

| Role | Platform | Purpose |
|---|---|---|
| **Farmer** (or FPO/group lead) | App (primary), website | Lists produce, reviews bids, closes deals, tracks shipments. |
| **Buyer / trader** | App and website | Browses listings, bids, posts demand, pays, schedules pickup. |
| **Transporter** | App (primary) | Posts routes and capacity, accepts loads, delivers. |
| **Field agent** | App | Helps farmers onboard and list on their behalf, with consent. |
| **Moderator / admin** | Website | Verification, disputes, catalog, price data, platform health. |

---

## 4. Features

### 4.1 Onboarding, verification, and trust
- Role-based registration with profile, location (village, district, state), and relevant details (crops, buyer business type, vehicle types and capacity).
- **Verification tiers:** basic (contact verified) and verified (document or reference review by moderators). Verification documents live in private storage, are used for review only, and are deleted after review per policy. **Do not store national identity numbers** beyond what is strictly required.
- **Field-agent assisted onboarding:** agents create and manage farmer accounts on a farmer's behalf with recorded consent, and the farmer can claim the account later.
- Reputation: completed deals, on-time delivery, quality accuracy, ratings, and dispute history, visible as trust signals.
- Farmer groups and FPOs can aggregate produce under one account with member shares.

### 4.2 Produce listings and demand
- Listing: crop and variety, grade, quantity, harvest or availability date, pickup location, photos, reserve price, and sale mode (**time-boxed bidding**, **fixed price**, or **make an offer**). Partial-quantity sales, listing lifecycle (draft, live, closed, sold, expired, cancelled), and moderation.
- **Buyer demand posts:** buyers post what they want to buy, and farmers respond with offers.
- Standardized crop catalog with units and grades, extensible by admins, and photo guidance.

### 4.3 Bidding engine
- Bids with price, quantity, and pickup terms. Rules for increments, **anti-sniping extension**, reserve handling, bid retraction, collusion and self-bid detection, and ties.
- Real-time bid updates to all viewers, with a complete audit trail for every bid.
- Farmers can accept early, counter, split quantity across winning bids, or let the auction close. Simultaneous bids and acceptance must never produce inconsistent state.
- On acceptance a **deal** is created recording price, quantity, pickup window, payment terms, and both parties' confirmation.

### 4.4 Price intelligence
- **Price trends** per crop, market, and region with history, seasonality, and current spread. Ingest free public mandi price data (for example Government of India open data such as data.gov.in and Agmarknet-type sources). Check availability, API-key needs, rate limits, and license terms yourself, document them, and walk the owner through any key sign-up. Always show "data as of" and never present stale data as live.
- A **fair price range** when listing or bidding, combining public data with platform transaction data, with the method explained in plain language.
- Price alerts when a crop crosses a threshold in a chosen market.
- Use simple, explainable analytics only (moving averages, percentiles, seasonal comparisons), with no claims of precise prediction.

### 4.5 Logistics and load pooling
- Transporters post routes (origin, destination, date, capacity, vehicle, rate basis), and farmers and buyers post load requests. Vehicle and document verification for transporters.
- **Load pooling:** match multiple loads going the same direction in the same window into one vehicle, split cost fairly by weight and distance, and show estimated savings. Consider proximity, timing, capacity, and produce compatibility (such as perishables).
- Booking flow: request, quote, accept, pickup confirmation, delivery confirmation, rating. **Live shipment tracking** from the transporter's app (throttled and battery-conscious) with milestone notifications.
- Use free map data for distance estimates. No paid routing APIs.

### 4.6 Deals, documents, and disputes
- Deal summary and invoice PDFs, quality-at-delivery confirmation, and short-quantity or quality adjustments with both parties' agreement.
- **Dispute workflow:** raise an issue (quality mismatch, short quantity, non-payment, no-show) with evidence, moderator mediation, outcomes recorded against reputation, and linkage to held payments (Section 6).

### 4.7 Communication
In-app messaging per deal with templates for common messages, report-a-message, and privacy rules (contact details shared only after a deal or by explicit opt-in). Admin advisories and announcements.

### 4.8 Notifications
Per Section 9, with these triggers at minimum: new bid, outbid, auction ending, bid accepted, deal updates, payment events, transport matches, shipment milestones, price alerts, dispute updates, and verification outcomes.

### 4.9 Admin and analytics
Verification queues, moderation, dispute handling, catalog and market management, user management, audit log, and platform analytics (listings, bids per listing, conversion, price realized versus market, transport utilization, pooling savings, commission revenue).

### 4.10 Website
Public listing browse and price trend pages, farmer, buyer, and transporter dashboards, the admin console, and public marketing, help, and legal pages. The website is a full participant, not a brochure.

---

## 5. Product-specific architecture guidance

- **Auctions:** each auction has a single source of truth for bid ordering and closing time. Server-side clocks only, with correct anti-sniping extension. The bidding engine is an isolated, heavily tested module.
- **Real-time:** bid and shipment updates reach clients within about a second via the best free mechanism on Cloudflare.
- **Matching module** for pooling, isolated and testable, with an explainable cost-split formula.
- **Price ingestion pipeline:** scheduled fetch, normalize, store, with failure handling and freshness tracking.
- **Geospatial queries** indexed, with coarse location sharing until a deal exists.
- **Low-end device and weak network:** lightweight screens, image compression before upload, resumable uploads, retry-friendly requests, and queued offline actions.
- **Background jobs:** auction closing, reminders, price alerts, stale listing cleanup, pooling re-matching, payment reconciliation, and dispute timers.
- **Idempotency** for bids, acceptances, payment events, and notification sends.

---

## 6. Payments, deal protection, and market data

### 6.1 Payments and protection
- Process deal payments through **Razorpay** (UPI, cards, netbanking). Where **Razorpay Route** supports it for this account, hold funds and release them to the seller on delivery confirmation (or auto-release after a dispute window), giving escrow-like protection. Check current Route capabilities, eligibility, and restrictions yourself, document them, and build the linked-account onboarding for sellers.
- Where holds are unavailable, support payment at deal acceptance with direct settlement, and **direct bank or UPI settlement** with recorded confirmation by both parties. Be transparent in the product about which protection applies to each deal.
- Make everything work end to end in **test mode**, switching to live by keys only, and document what the owner must apply for (business KYC, Route activation), with links.
- **Signature-verified, idempotent, replay-safe webhooks**, refunds, partial releases tied to dispute outcomes, a **reconciliation job**, and complete payment audit trails.

### 6.2 Platform revenue
- Configurable commission on completed deals and optional paid features, set by the super admin and enforced server-side, with transparent fee display before a deal is accepted. Platform invoices for fees, with tax-ready fields.

### 6.3 Market data and compliance
- Public price data sources, licenses, and refresh cadence documented and monitored on the status page.
- Terms covering produce quality representations, dispute rules, prohibited items, and fee schedules. Marketplace and agricultural trade regulations that affect listing and trading are researched and recorded in `DECISIONS.md`, with items needing the owner's legal review flagged in the checklist.

---

## 7. Milestones

1. **Foundation:** repo, CI/CD, staging and production, Neon schema (with geospatial), auth (Brevo email and Google), sessions, roles, system status page.
2. **Profiles and trust:** onboarding, field-agent flow, verification tiers, reputation, groups.
3. **Listings and demand:** catalog, listing lifecycle, photos, sale modes, buyer demand posts.
4. **Bidding and deals:** engine, real-time updates, anti-sniping, deal creation, confirmations, documents.
5. **Money:** payments, protection and release, refunds, reconciliation, commission, platform invoices.
6. **Price and logistics:** ingestion pipeline, trends, fair-price range, alerts, transporter routes, pooling, tracking.
7. **Hardening and launch:** disputes, messaging, admin tools, analytics, security review, load test, restore drill, accessibility, localization (English, Hindi, and Bengali), release-signed builds, documentation, owner guide.

---

## 8. Authentication (complete and production-grade)

### 8.1 Email sign-in through Brevo
- **Passwordless email sign-in** using both a **one-time code** (6 digits, short expiry, single use, stored hashed) and a **magic link**. Either completes the same login. Agent decides whether to also offer optional passwords.
- Send through the **Brevo transactional email API** with proper HTML and plain-text templates for: sign-in code, welcome, new-device sign-in notice, email change confirmation, invitation, and account deletion confirmation.
- Abuse protection: per-email and per-IP rate limits, resend cooldown, attempt limits with lockout, **Cloudflare Turnstile** (free) on the request endpoint, and identical responses for known and unknown emails (no account enumeration).
- **Deliverability must be handled, not assumed:** guide the owner through verifying a Brevo sender, and through SPF, DKIM, and DMARC if they have a domain. State honestly in the checklist that sending from a free-mail address (such as Gmail) through Brevo may be rejected or spam-foldered under current mailbox-provider rules, and that a verified domain is the fix when the owner chooses to buy one. Changing the sender must be a configuration change only.
- **Brevo free-tier limits:** the daily send cap is real. Queue outbound email, give authentication emails absolute priority over everything else, track quota usage, alert the owner at 80%, and degrade non-essential email gracefully instead of failing.
- Process Brevo **webhooks** (bounces, spam complaints, unsubscribes), suppress sends to hard-bounced addresses, and honor unsubscribe for non-essential mail. Security and transactional mail is always allowed.
- The magic link must open the **app** on Android when installed (verified App Links) and the website otherwise.

### 8.2 Google sign-in
- Google sign-in on the **Flutter app (Android)** and the **website**, for any Google account.
- The backend **verifies the Google ID token** (signature, issuer, audience, expiry, `email_verified`) on every sign-in. The client is never trusted.
- Configure the OAuth consent screen for **production** (published), not "testing", so users outside a test list can sign in. Include the privacy policy URL, terms URL, and authorized domains it requires. Create the Android OAuth clients with the SHA-1 fingerprints of **both debug and release keystores** (and Play app signing if used) and a web client. The owner will need to do parts of this: hand-hold with exact steps and links.
- **Account linking:** the same verified email links Google and email sign-in to one account. Show linked methods, allow unlinking only if another method remains, and block takeover through unverified emails.

### 8.3 Sessions and accounts
- Short-lived access tokens, **rotating refresh tokens with reuse detection**, secure storage on device (platform keystore), secure cookies on web, a list of active sessions and devices with revoke, "sign out everywhere", and re-authentication before sensitive actions.
- Profile management, email change with verification, and a recovery path for users who lose access to their email (documented, admin-assisted, identity-checked).
- **In-app and web account deletion** with confirmation, cascading removal or anonymization according to the retention rules, and a public deletion-request page (also required for app store listings).
- Invitation flows (join a tenant by emailed invite or code) that work for new and existing users.
- Authorization is **role- and tenant-based, enforced server-side** on every endpoint. The client is never trusted.

---

## 9. Platform foundations (every production product needs these)

- **Public website:** landing, features, pricing/plans where relevant, FAQ and help, contact and support form (stored and emailed), privacy policy, terms of service, refund and cancellation policy wherever money moves, data-deletion page, and SEO basics (meta tags, Open Graph, sitemap, robots, structured data where useful).
- **Legal documents:** draft the privacy policy and terms from standard patterns adapted to this product, aligned with the principles of India's Digital Personal Data Protection Act, 2023 (notice, consent, purpose limitation, access, correction, erasure, grievance contact). Mark clearly in the checklist that the owner should have them reviewed, since they are not legal advice. Record user consent with timestamps and versions.
- **Notifications infrastructure:** FCM sent server-side via the HTTP v1 API, token lifecycle (register, rotate, multi-device, prune dead tokens), Android notification channels with proper importance levels, the Android 13+ permission flow, high-priority delivery for time-critical alerts, delivery logs, retries with backoff, an in-app notification inbox that mirrors pushes, and per-user preferences. Email notifications go through the Brevo rules in Section 8.1.
- **File handling:** private object storage on Cloudflare R2 with signed URLs, type, size, and content validation, image compression before upload, and retention rules. Never store files in the database.
- **Localization:** an i18n framework in both app and web with externalized strings. Ship **English and Hindi**, and Bengali if feasible. INR currency, IST default with per-entity time zones stored in UTC, and locale-aware dates and numbers.
- **Admin and operations console:** the system status page from Section 1, user and tenant lookup with support tools (with audit logging and appropriate consent boundaries), feature flags, job and queue visibility, email and push logs, and an audit log viewer.
- **In-product help and feedback:** help center or FAQ, a report-a-problem form that attaches non-sensitive diagnostics, release notes, and a **minimum-supported-app-version check** that can require users to update.
- **Background work:** durable queues and scheduled jobs (Cloudflare Queues and Cron Triggers, or a database-backed equivalent) that are idempotent, retried, and visible, with dead-letter handling.
- **API:** versioned, documented (OpenAPI), consistent error format, pagination, rate limiting, and idempotency keys on every money-moving or message-sending operation.
- **Analytics:** privacy-respecting product analytics and crash reporting using free tools (Cloudflare Web Analytics for web, Firebase Analytics and Crashlytics for the app), with consent where required.

---

## 10. Security and privacy

- Build to a recognized baseline (OWASP ASVS and the OWASP Mobile guidance). Validate all input, encode all output, protect against CSRF, set a strict CORS policy and security headers including a Content Security Policy, and use least-privilege database roles.
- Encrypt in transit everywhere. Use encrypted storage for anything sensitive on devices. Keep secrets only in platform secret stores, never in the repo, logs, or client bundles. Document a key rotation procedure.
- **Tenant isolation is a security boundary.** Enforce it in the data-access layer and prove it with automated tests that attempt cross-tenant reads and writes on every resource type.
- Secure file uploads (type and size checks, no executable content, private storage, signed and expiring URLs). Scrub personal data from logs and error reports.
- Cloudflare WAF and rate-limiting rules (free tier), Turnstile on public forms, brute-force protections, and an immutable audit trail for sensitive actions.
- Dependency and code scanning in CI (Dependabot and CodeQL, both free), a `security.txt`, a vulnerability reporting path, and a written incident-response runbook.
- **Privacy:** collect the minimum, state the purpose, record consent, give users export and deletion, enforce retention with automated purging, and keep sensitive categories (health, financial, identity documents) behind stricter access and shorter retention.

---

## 11. Reliability and operations

- **Environments and delivery:** staging and production, CI/CD that tests, builds, migrates, and deploys automatically, forward-only database migrations with a documented rollback approach, and safe handling of migrations on live data.
- **Backups and recovery:** use Neon point-in-time restore within its free window, **plus** scheduled logical backups to R2, and perform and document an actual **restore drill**.
- **Observability:** structured logs, error tracking (Sentry free tier on backend and web, Crashlytics on the app), health and readiness endpoints, and external uptime monitoring on a free service that emails the owner on failure.
- **Free-tier awareness:** document the limits of every service in use (Neon compute and storage, Workers requests, R2, Brevo daily sends, FCM, and others), measure actual usage, surface it on the status page, alert the owner at 80% of any limit, and document the upgrade path for each.
- **Performance:** set and meet budgets for API latency and app startup, review indexes and slow queries, cache sensibly, and run a **load test** (k6 or similar, free) on the real critical flows, documenting results and the capacity found.
- Graceful degradation when a dependency is down (queue and retry instead of failing the user), and runbooks for the predictable failures.

---

## 12. Testing

- Unit tests for business logic, integration tests against a real Postgres, and API contract tests.
- End-to-end tests for web (Playwright or equivalent) and mobile (Flutter integration tests) covering sign-up, sign-in by email and by Google, and every primary flow for every role.
- Security tests: an authorization matrix per role and resource, tenant-isolation tests, rate-limit and lockout tests, and webhook signature tests.
- Accessibility checks, migration tests, and a backup-restore test.
- **Real-world verification in staging:** real Brevo emails delivered to real inboxes, real Google sign-in with several accounts, real push delivery on a physical Android device (including app in background and killed states), deep links, and real payment test-mode transactions where applicable.
- CI blocks merges on failing tests. Run the complete suite and fix every failure before declaring any milestone done.

---

## 13. Release, distribution, and documentation

- **Web:** deployed on Cloudflare with HTTPS, sensible caching and redirects, and the default free subdomain. A custom domain is an optional owner decision, and the system must work fully without one.
- **Android:** signed release **AAB and APK**, versioning, shrinking and obfuscation configured, and release keystore generation with exact instructions for the owner to **back it up safely** (losing it blocks future updates). Provide the APK through a download page on the website and GitHub Releases, with an in-app update prompt.
- **Play Store readiness package:** listing text, data-safety form answers, privacy policy and account-deletion URLs, content-rating notes, and a screenshot checklist. Submitting requires a one-time Google fee, so that is the owner's optional call.
- **iOS:** keep the code iOS-compatible and verify the build where free. Publishing requires the paid Apple Developer Program, so it is the owner's optional call.
- **Documentation:** product-level `README.md`, `DECISIONS.md`, `SETUP_CHECKLIST.md`, an `OWNER_GUIDE.md` written for a non-developer (how to see that everything is healthy, what to do when something breaks, which free limits to watch, how to restore a backup), an environment-variable reference, API docs, architecture overview, runbooks, and in-product help for each role.
- Semantic versioning, a changelog, and tagged releases on GitHub.

---

## 14. Definition of done

- Every feature in Section 4 works end to end for every relevant role, with real integrations.
- A new customer can sign up with Google or email, self-onboard, and operate with no manual help.
- Email sign-in through Brevo and Google sign-in work in production for arbitrary users, including on the release-signed Android build.
- Money flows (where applicable) work in test mode end to end and switch to live by configuration only.
- Tenant-isolation, authorization, and domain-logic tests pass, and the load test and restore drill are completed and documented.
- Staging and production are deployed, monitored, and backed up, with no secrets in the repo.
- Legal pages, account deletion, and data export are live.
- The owner has a complete setup checklist and owner guide, and every autonomous decision is recorded in `DECISIONS.md`.
