# Engineering Highlights (Recruiter & Reviewer Guide)

- **Concurrency-Safe Auction Engine**: Tested under 10-way parallel competing bids and duplicate idempotency retries on real PostgreSQL (`SELECT ... FOR UPDATE` row locks + unique idempotency index).
- **Zero-Paid-API Architecture**: Runs on free tiers of Neon, Cloudflare Workers + Durable Objects + R2, Brevo SMTP API, Firebase FCM, `data.gov.in` Agmarknet, and Haversine road-corridor estimation.
- **Portable Pure Domain Package**: Core bidding, load pooling, price intelligence, and pure TypeScript `%PDF-1.4` invoice generation compile with zero Node/DOM dependencies so they run inside Cloudflare Workers, Node, and browser simulators identically.
- **Privacy-by-Default Projections**: Public listing endpoints strip exact farm gate addresses; deal endpoints redact phone numbers until both parties confirm terms.
- **Rural-First Android Client**: Flutter Material 3 app with client-side validation, low-bandwidth list design, and persistent `SharedPreferences` offline action queue replaying with idempotency keys.
