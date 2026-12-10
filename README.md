# KC Live Map

An interactive map of every concert and sporting event in the Kansas City area (50-mile radius) from today through the end of 2027.

- One glowing pin per venue: pink for concerts, teal for sports, split when a venue hosts both. Pin size grows with the number of events.
- Click a pin to see the venue's events with dates, times and ticket links.
- Filter by type and by month.

## Data

[`fetch.mjs`](fetch.mjs) combines:

- **Pro and college sports, no key needed:** the Royals from MLB's public Stats API, plus the Chiefs, Sporting KC, KC Current, KU football and basketball, and UMKC basketball from ESPN's public schedule feeds. Home games only.
- **Concerts and everything else:** the [Ticketmaster Discovery API](https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/) and the [SeatGeek API](https://developer.seatgeek.com/), when their keys are set.

Games listed in more than one source are kept once, and the result goes to [`events.json`](events.json). A GitHub Action re-runs it every morning and redeploys the page, so new league schedules show up as they're released.

ESPN's feeds are public but undocumented, so they can change without notice.

## Run it yourself

Needs Node 22 or newer. Sports work with no keys; concerts need a Ticketmaster or SeatGeek key (both require an approved developer account).

```bash
node fetch.mjs                # add TICKETMASTER_KEY=... and/or SEATGEEK_CLIENT_ID=... in front for concerts
python3 -m http.server 8000   # then open http://localhost:8000
node --test                   # tests for parsing and de-duplication
```

Built with [Leaflet](https://leafletjs.com) and [OpenStreetMap](https://www.openstreetmap.org) tiles. No framework, no build step.
