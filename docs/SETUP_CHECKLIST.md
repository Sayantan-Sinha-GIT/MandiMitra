# Owner Setup Checklist (Free-Tier External Services)

Follow these numbered steps only when you are ready to connect live cloud services for production deployment. Local development and demo verification work immediately out of the box with zero external keys.

## 1. Neon (Free Serverless PostgreSQL)
1. Open [https://console.neon.tech/](https://console.neon.tech/) and sign in with GitHub or email.
2. Click **Create Project** -> Name: `mandimitra` -> Region: **AWS Singapore (`ap-southeast-1`)** or **Mumbai** -> Click **Create**.
3. On the Dashboard, copy the **Pooled Connection String** (`postgresql://...`).
4. Paste it into `.env` locally as `DATABASE_URL=...`, or run `npx wrangler secret put DATABASE_URL` inside `apps/api` before production deploy.

## 2. Cloudflare (Workers, Pages, R2 & Durable Objects)
1. Open [https://dash.cloudflare.com/](https://dash.cloudflare.com/) and sign up / sign in on the Free plan.
2. In the left sidebar, go to **R2 Object Storage** -> **Create bucket** -> Name: `mandimitra-produce-photos`.
3. Run `npx wrangler login` once in your terminal to authorize Wrangler CLI.
4. Set required production secrets inside `apps/api`:
   - `npx wrangler secret put AUTH_SECRET` (paste any random 32+ character string)
   - `npx wrangler secret put DATABASE_URL` (paste your Neon connection string)

## 3. Brevo (Free Transactional Email — 300 emails/day)
1. Open [https://app.brevo.com/](https://app.brevo.com/) and create a free account.
2. Go to **Settings > Senders, Domains, IPs > Senders > Add a sender** and verify your sender email (e.g., `noreply@yourdomain.com` or your verified Gmail).
3. Go to **Settings > SMTP & API > API Keys > Generate a new API key**, copy the `xkeysib-...` key.
4. Set `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` in `.env` or via `npx wrangler secret put BREVO_API_KEY`.

## 4. Google OAuth (Google Sign-In for Web & Android)
1. Open [https://console.cloud.google.com/apis/credentials](https://console.cloud.google.com/apis/credentials).
2. Create a project (`MandiMitra`) -> Configure **OAuth Consent Screen** (External).
3. Click **Create Credentials > OAuth Client ID > Web application**. Add `http://localhost:8787` and your Cloudflare Pages URL to **Authorized JavaScript origins**.
4. Copy the **Client ID** into `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`.

## 5. Firebase Cloud Messaging (Free Push Notifications)
1. Open [https://console.firebase.google.com/](https://console.firebase.google.com/) -> **Add Project** -> `mandimitra-push`.
2. Go to **Project Settings > Service accounts > Generate new private key** (JSON).
3. Copy Project ID into `FCM_PROJECT_ID` and the minified JSON into `FCM_SERVICE_ACCOUNT_JSON` (never commit the JSON file to git).

## 6. Agmarknet Public Mandi Prices (`data.gov.in` Free API)
1. Open [https://data.gov.in/](https://data.gov.in/) -> Register a free account -> Go to **My Account > API Key** and generate a free key for Resource `9ef84268-d588-465a-a308-a864a43d0070` (Current Daily Price of Various Commodities from Various Markets).
2. Paste the key into `DATA_GOV_IN_API_KEY` (or run `npx wrangler secret put DATA_GOV_IN_API_KEY`).

## 7. Razorpay & Cloudflare Turnstile (Optional Upgrade Configuration)
1. **Razorpay Test / Live Payments**: Create a Razorpay account at [dashboard.razorpay.com](https://dashboard.razorpay.com/), complete Business KYC, and apply for **Razorpay Route** if escrow-like linked-account payouts are desired. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` (webhook URL: `https://<worker>/api/v1/payments/webhook/razorpay`). Until added, deals run cleanly via transparent direct settlement confirmation.
2. **Cloudflare Turnstile (Free Anti-Bot)**: In [dash.cloudflare.com](https://dash.cloudflare.com/) -> **Turnstile**, add a free widget for your Workers domain and set `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`.
3. **Custom Domain Email Deliverability (Brevo SPF/DKIM/DMARC)**: Sending via a free `@gmail.com` sender works for test OTPs, while a custom domain verified with Brevo DKIM + DMARC avoids ISP spam filters at high volume.

## 8. Direct Android APK Distribution
Android builds distribute directly as an APK via `/mobile` and GitHub Releases (`v1.0.0`) with zero app-store fee requirements. Always keep your Android signing keystore backed up safely offline so future APK releases preserve seamless in-place updates.
