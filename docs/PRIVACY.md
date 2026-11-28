# Privacy, Data Minimization & Synthetic Demo Notice

1. **Coarse-to-Exact Location Gating**: Listings publish only district/village names and coarse coordinates (`coarse_lat`, `coarse_lng`). Exact farm-gate pickup addresses and user phone numbers remain hidden on public routes and unconfirmed deals until both parties confirm deal terms (`contact_shared = TRUE`).
2. **Signed Media Access**: Uploaded produce photos are validated by magic bytes, capped at `5 MB`, and served exclusively via short-lived HMAC-SHA256 signed URLs (`/api/v1/uploads/:id?exp=...&sig=...`).
3. **Synthetic Demo Data**: All pre-seeded `.demo` accounts (`farmer@mandimitra.demo`, `buyer@mandimitra.demo`, `transporter@mandimitra.demo`, `admin@mandimitra.demo`), phone numbers (`+91-9820000xxx`), and sample mandi reference datasets are clearly fictional for demonstration purposes.
4. **No Escrow / Funds Held**: MandiMitra v1 records agreed off-platform payment methods (`UPI`, `Bank Transfer`, `COD`) without storing bank credentials or processing money.
