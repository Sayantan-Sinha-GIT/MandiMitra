# Google Play Store Readiness Package (MandiMitra Android v1.0.0)

This checklist holds everything needed when you choose to pay the one-time $25 Google Play Developer Console fee. In the meantime, the compiled Android APK is distributed free via GitHub Releases and the `/mobile` page.

## 1. App Metadata
- **App Name**: MandiMitra - Produce Auctions & Freight
- **Package ID**: `com.mandimitra.app`
- **Short Description (<= 80 chars)**: Direct farm produce auctions, APMC fair prices, and shared corridor trucks.
- **Full Description**: MandiMitra connects farmers, FPOs, wholesale buyers, and agri-transporters directly without opaque middlemen. Features server-clocked live bidding with anti-sniping protection, explainable Agmarknet moving averages and P25-P75 fair price bands, weight-by-distance corridor load pooling, direct or gateway-protected settlements, bilingual support (English, Hindi, Bengali), and offline-queued actions for weak rural networks.
- **Category**: Business / Productivity

## 2. Mandatory Play Console URLs (Live in Production)
- **Privacy Policy URL**: `<PRODUCTION_ORIGIN>/privacy`
- **Account & Data Deletion URL**: `<PRODUCTION_ORIGIN>/delete-account`
- **Support URL**: `<PRODUCTION_ORIGIN>/help`

## 3. Data Safety Questionnaire Summary
- **Data Collected**: Name, Email address (for OTP/Google auth), approximate/coarse district location (village/hub coordinates for matching before deal confirmation), user-uploaded produce photos, in-app deal messages, Firebase installation/push token.
- **Encrypted in Transit**: Yes (HTTPS / TLS everywhere).
- **Can Users Request Data Deletion?**: Yes, both in-app (`Account -> Delete Account`) and publicly at `/delete-account`.
- **Shared with Third Parties**: Counterparty contact info is revealed strictly between matched buyer and farmer after both confirm deal terms.

## 4. Signing & Keystore Backup Checklist
- Built unsigned/release APK at `releases/mandimitra-v1.apk` (also published on GitHub Release `v1.0.0`).
- **Critical**: Before uploading an AAB to Play Console, generate a dedicated release upload keystore (`keytool -genkeypair`), back up the `.jks` file and passwords in two offline locations, and add the SHA-1 fingerprint from Play App Signing to Firebase Project `mandimitra-prod-2026` -> Android App (`com.mandimitra.app`).
