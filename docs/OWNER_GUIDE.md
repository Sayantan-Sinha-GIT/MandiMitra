# MandiMitra Owner Guide (Non-Developer Operations Manual)

Welcome to **MandiMitra**, your live agricultural auction, mandi price intelligence, and pooled farm-to-market logistics platform.

## 1. Checking That Everything Is Healthy
1. Open the website and sign in with your owner Google or Brevo email account (`srimantasutapa123@gmail.com`).
2. Visit **`/admin`** (or click **System Status & Admin** in the footer).
3. Inspect the **System Health & Free-Tier Telemetry** panel:
   - **neonPostgres: LIVE**: Database connected and responsive (`dbLatencyMs` typically `< 150ms`).
   - **brevoEmail: LIVE**: Verification codes and receipts deliver via Brevo. Watch **Brevo 24h** count; once utilization hits **80%** (`240/300` emails), non-essential digests automatically pause so login verification emails continue delivering.
   - **googleSignIn: LIVE**: Users can sign in with Google on both Web and Android.
   - **Optional Upgrades (`STANDBY`)**: Any missing optional key (`DATA_GOV_IN_API_KEY`, `FCM_SERVICE_ACCOUNT_JSON`, `RAZORPAY_KEY_ID`, `TURNSTILE_SITE_KEY`, `PRODUCE_BUCKET` R2) is explicitly listed with what enabling it unlocks.

## 2. Managing Trade, Commissions & KYC Approvals
- **Approve Verified Sellers & Buyers**: On `/admin`, inspect submitted KYC notes and click **Approve** or **Reject**. Upon completion, private verification document references (`verification_doc_url`) are automatically purged for privacy.
- **Adjust Platform Commission or Minimum App Version**: Under **Platform Settings** on `/admin`, set commission in basis points (`150` = `1.50%`) or bump **Min Supported App Version** to prompt Android updates.
- **Mediate Disputes & Broadcast Market Advisories**: Review deal disputes (`quality_mismatch`, `short_quantity`, `non_payment`, `no_show`) and publish APMC announcements visible on the homepage banner.

## 3. Free-Tier Limits & Upgrade Triggers
| Service | Free Allowance | Auto-Guardrail | Upgrade Path |
|---|---|---|---|
| Cloudflare Workers | 100,000 requests/day | Static assets cached on edge; API bundle < 350 KiB gzipped | Upgrade Workers Paid ($5/mo) only when traffic exceeds 100k API calls/day |
| Neon Postgres | 0.5 GB storage, branching, Point-in-Time Restore (free window) | Indexed queries + clean production start | Scale Neon Launch tier when DB > 0.5 GB |
| Brevo Email | 300 emails/day | Auth OTP emails reserved in final 20% headroom | Add custom domain SPF/DKIM/DMARC or upgrade Brevo plan |
| Firebase Auth & FCM | Free Google Auth + Unlimited FCM push | Dead push tokens (`UNREGISTERED`) cleaned automatically | Enable `FCM_SERVICE_ACCOUNT_JSON` secret in Cloudflare Worker |

## 4. Restoring a Backup
- **Instant Cloud Point-in-Time Restore (Neon)**: Log in to [console.neon.tech](https://console.neon.tech/), open project **MandiMitra (`patient-waterfall-76179976`) -> Branches -> Restore**, and choose any recent timestamp.
- **Staging vs Production Isolation**: Always test structural changes on the **`mandimitra-staging`** Worker and Neon **`staging`** branch before deploying to Production **`mandimitra`**.
