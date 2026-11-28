# Price Data Sources & Fair Range Methodology

## Data Sources
- **Live Source (when `DATA_GOV_IN_API_KEY` is configured)**: Ministry of Agriculture & Farmers Welfare Agmarknet daily arrivals & modal prices via `data.gov.in` Resource `9ef84268-d588-465a-a308-a864a43d0070`.
- **Seeded Reference Fallback (when no key is configured)**: A documented 90-day multi-APMC dataset across Nashik, Lasalgaon, Vashi, Pune, Indore, Guntur, Ratnagiri, and Khanna. Every chart and endpoint explicitly prints `Data as of <YYYY-MM-DD>` and `Seeded Agmarknet Reference` — never misrepresenting reference data as live.
- **Staleness Flag**: Any dataset older than `48 hours` flips `isStale = true` in API responses and surfaces a visual warning indicator.

## Fair Price Range Calculation
1. Compute the 30-day APMC modal **interquartile band (`P25` to `P75`)** and median **`P50`**.
2. Compute **7-day and 30-day Simple Moving Averages (SMA)** and monthly seasonal averages.
3. When verified non-cancelled platform `deals` exist for the crop, blend `P50` (65% weight) with the volume-weighted average platform deal rate (35% weight) to derive the **Fair Midpoint**, bounded by the interquartile half-spread.
4. No opaque AI price predictions are claimed.
