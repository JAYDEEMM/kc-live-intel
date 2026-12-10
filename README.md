# KC Live Intel

**Live:** [2D map](https://jaydeemm.github.io/kc-live-intel/) · [3D view](https://jaydeemm.github.io/kc-live-intel/3d.html)

An interactive map of every concert and sporting event in the Kansas City area (50-mile radius) from today through the end of 2027.

- One glowing pin per venue: pink for concerts, teal for sports, split when a venue hosts both. Pin size grows with the number of events.
- Click a pin to see the venue's events with dates, times and ticket links.
- Ask questions in plain English ("concerts under $30 this weekend?") in the Ask bar, answered by Gemini from the event list through a small [Cloudflare Worker](chat-worker/) that keeps the API key private.
- Filter by type and by month, or tap a team button (Chiefs, Royals, KU, UMKC and others, in team colors) to see just its home games. Buttons appear only for teams that have games in the data; team matching lives in [`teams.mjs`](teams.mjs).

## 3D view

[`3d.html`](3d.html) shows the same events in 3D ([live](https://jaydeemm.github.io/kc-live-intel/3d.html)):

- A column rises from each venue with events in the chosen window. Height follows the venue's approximate capacity (square-root scaled, so a 1,500-seat arena stays visible next to Arrowhead).
- A timeline at the bottom picks a 1-day, 7-day or 30-day window. Press play to step through the year day by day.
- Gold arcs connect venues whose events start within 3 hours of each other on the same day, when at least one venue holds 5,000 or more (stadiums, arenas, Allen Fieldhouse, Starlight). Two club shows on one night aren't flagged. "Next busy day" jumps to the next date with an overlap.
- Camera buttons fly to the metro area, downtown and Power & Light, the Truman Sports Complex and Lawrence, with real 3D buildings from OpenStreetMap.

Capacities are public figures kept in [`overlaps.mjs`](overlaps.mjs). Arcs mark scheduling overlaps only; they aren't a traffic forecast.

## Data

[`fetch.mjs`](fetch.mjs) combines:

- **Pro and college sports, no key needed:** the Royals from MLB's public Stats API, plus the Chiefs, Sporting KC, KC Current, KU football and basketball, and UMKC basketball from ESPN's public schedule feeds. Home games only.
- **Concerts, no key needed:** the concert listings on [Visit KC](https://www.visitkc.com/events/) (the city's tourism site, strongest on symphony, jazz and theatre-hall shows), plus the public event feeds of [The Granada](https://www.thegranada.com), [The Bottleneck](https://www.thebottlenecklive.com) and the [Folly Theater](https://www.follytheater.org).
- **Arena, amphitheater and everything else:** the [Ticketmaster Discovery API](https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/) and the [SeatGeek API](https://developer.seatgeek.com/), when their keys are set. Most big-venue shows only come from these.

Events listed in more than one source are kept once, and the result goes to [`events.json`](events.json). A GitHub Action re-runs it every morning and redeploys the page, so new schedules show up as they're released.

ESPN's, Visit KC's and the venues' feeds are public but undocumented, so they can change without notice. If a website source fails, the refresh keeps that source's events from the last good run.

## Run it yourself

Needs Node 22 or newer. Sports and the keyless concert sources work as is; arena shows need a Ticketmaster or SeatGeek key (both require an approved developer account).

```bash
node fetch.mjs                # add TICKETMASTER_KEY=... and/or SEATGEEK_CLIENT_ID=... in front for more concerts
python3 -m http.server 8000   # then open http://localhost:8000 (2D) or /3d.html
node --test                   # tests for parsing, de-duplication, overlaps and capacities
```

2D map: [Leaflet](https://leafletjs.com) with [OpenStreetMap](https://www.openstreetmap.org) tiles. 3D view: [MapLibre GL JS](https://maplibre.org) and [deck.gl](https://deck.gl) on [OpenFreeMap](https://openfreemap.org) tiles. No framework, no build step, no API keys for the maps.
