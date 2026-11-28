# 3-Minute Live Demo Script

1. **Farmer Lists Produce (0:00–0:45)**: Open `/auth`, click **Rameshwar Patil (Farmer)** -> `/farmer`. Publish a `40 qtl` Red Onion lot (`₹2,550` reserve, `₹50` increment) or inspect `lst-onion-live`.
2. **Real-Time Bidding & Anti-Sniping (0:45–1:40)**: Open `/auctions/lst-tomato-snipe` in two windows (or switch to **Priya Deshmukh (Buyer)**). Place a competitive bid inside the closing window -> observe instant SSE update and automatic `+180s` anti-sniping extension in the audit trail.
3. **Deal Closing & Off-Platform Receipt (1:40–2:20)**: Switch back to Farmer -> accept the winning bid (or split across two bids) -> Buyer confirms deal terms in `/deals/:id` -> contacts unlock -> click **Download PDF Invoice**.
4. **Load Pooling Cost Cut (2:20–3:00)**: Open `/logistics` -> view **Recommended Load Pools** combining Lasalgaon Onions (`22 qtl`) + Pimpalgaon Tomatoes (`26 qtl`) on Nashik → Vashi -> verify `> 40%` cost/quintal savings -> click **Book Pooled Dispatch**, then mark **Delivered** from `/transporter`.
