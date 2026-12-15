# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Locals planning a night out:** Kansas City–area people deciding what to go to tonight, this weekend or later in the season, comparing concerts and games by date, time, price and venue, then clicking through to buy tickets.
- **People working around the crowds:** residents, commuters, drivers and venue neighbors checking when big events will fill the roads and parking, especially when two big events overlap.
- **Portfolio viewers:** employers and clients looking at the project as an example of the owner's work. It must work and impress for them without any explanation.

Most visits are on phones, often on the go; the 3D view is a desktop showcase that should still work on phones.

## Product Purpose

One public map of Kansas City's concerts and sporting events through the end of 2027, refreshed daily from public sources. Success: a visitor answers "what's on, where, when, and how much" in seconds, and reaches a ticket or event page in one more tap.

## Positioning

**Ask it anything.** Visitors ask questions in plain language ("concerts in Lawrence under $20 in January", "what's on the night of the Chiefs–49ers game?") and get answers drawn only from the real event list, with the map as the place the answer lives. Supporting it: every event on one map instead of checking each venue and team site, and same-day overlaps between big-venue events, which no other KC listing shows.

## Operating Context

- Two pages: a 2D map (Leaflet) and a 3D view (MapLibre + deck.gl) with a timeline.
- Data refreshes daily at about 5–6 am Kansas City time through GitHub Actions and is published on GitHub Pages at jaydeemm.github.io/kc-live-intel.
- Answers come from a Cloudflare Worker that sends the event list to Gemini; the API key never reaches the page. Limits: 300-character questions, 10 questions a minute per visitor, Google's free-tier quota.
- Event, ticket and venue pages are external (MLB, ESPN, Visit KC, venue sites, Ticketmaster, SeatGeek); the product links out rather than selling tickets.

## Capabilities and Constraints

- Sources: MLB and ESPN schedules (Royals, Chiefs, KC Current, Sporting KC, KU, UMKC), Visit KC concert listings, and The Granada, The Bottleneck and Folly Theater feeds. Ticketmaster and SeatGeek are built but waiting on API approval, so **most arena and amphitheater concerts are missing** until then.
- About 300 upcoming events at about 28 venues; roughly half have prices and most concerts have start times.
- An "overlap" means events within 3 hours on the same day at different venues, with at least one at a 5,000+ seat venue.
- Venue capacities are known for major venues only; others are estimates.
- Venue photos come from Wikimedia Commons with credit; 13 venues have one.
- Static site, no build step, no accounts, no tracking.
- **Coverage is stated honestly:** the product shows what it covers (venues, teams, date range, sources) and says arena shows are coming, never claiming "every event" while gaps exist.

## Brand Commitments

- Name: **KC Live Intel**.
- Team colors and official logos (via ESPN) identify teams.
- Concerts and sports are distinguished consistently across both pages.
- Factual data only: no invented events, prices, capacities or claims.

## Evidence on Hand

- Real event data: `events.json` (refreshed daily).
- Venue photos: Wikimedia Commons, credited in `photos.mjs`.
- Team logos: ESPN's public logo images.
- No testimonials, usage numbers or press exist; do not invent them.

## Product Principles

1. **Answers over browsing.** A question should end at a specific event a visitor can open, not a list they have to search again.
2. **Honest coverage.** Say exactly what is and isn't covered; a trusted "nothing else is on" matters more than a big number.
3. **Phone first, showcase second.** The everyday job happens on a phone; the 3D view earns its place by being striking without blocking that job.
4. **One tap to the real thing.** Every event leads to its official page or tickets.
5. **Kansas City, specifically.** Teams, venues and neighborhoods should feel local, not like a template for any city.

## Accessibility & Inclusion

WCAG 2.2 AA: keyboard and screen-reader access to every event (including those shown only in 3D), 44 px touch targets, reduced-motion support, and text contrast of at least 4.5:1.
