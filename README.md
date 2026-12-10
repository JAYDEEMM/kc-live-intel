# KC Live Map

An interactive map of every concert and sporting event in the Kansas City area (50-mile radius) from today through the end of 2027.

- One glowing pin per venue: pink for concerts, teal for sports, split when a venue hosts both. Pin size grows with the number of events.
- Click a pin to see the venue's events with dates, times and ticket links.
- Filter by type and by month.

## Data

[`fetch.mjs`](fetch.mjs) pulls events from the [Ticketmaster Discovery API](https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/) and the [SeatGeek API](https://platform.seatgeek.com/), drops games and shows listed on both, and writes [`events.json`](events.json). A GitHub Action re-runs it every morning and redeploys the page.

Events not sold through either site won't show, and far-off dates fill in as they're announced.

## Run it yourself

Needs Node 22 or newer and an API key from at least one site. Ticketmaster's key is free and instant. SeatGeek's needs manual approval, so it's optional.

```bash
TICKETMASTER_KEY=your-key SEATGEEK_CLIENT_ID=your-id node fetch.mjs
python3 -m http.server 8000   # then open http://localhost:8000
node --test                   # tests for parsing and de-duplication
```

Built with [Leaflet](https://leafletjs.com) and [OpenStreetMap](https://www.openstreetmap.org) tiles. No framework, no build step.
