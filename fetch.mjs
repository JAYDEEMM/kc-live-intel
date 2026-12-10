// Pulls Kansas City-area music and sports events from Ticketmaster and SeatGeek into events.json.
// Usage: TICKETMASTER_KEY=... SEATGEEK_CLIENT_ID=... node fetch.mjs   (either key alone also works)
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const KC = { lat: 39.0997, lon: -94.5786 };
const RADIUS_MI = 50;
const END = new Date('2028-01-01T06:00:00Z'); // midnight Dec 31 2027, Central time
const OUT = new URL('./events.json', import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url);
    if (res.status === 429 && attempt < 3) { await sleep(2000 * (attempt + 1)); continue; }
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url.split('?')[0]}`); // never log the key
    return res.json();
  }
}

const coords = (lat, lon) => {
  lat = Number(lat); lon = Number(lon);
  return lat && lon && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
};

export function fromTicketmaster(e) {
  const v = e._embedded?.venues?.[0];
  const seg = e.classifications?.[0]?.segment?.name;
  const type = seg === 'Music' ? 'music' : seg === 'Sports' ? 'sports' : null;
  const at = coords(v?.location?.latitude, v?.location?.longitude);
  const date = e.dates?.start?.localDate;
  if (!type || !at || !date) return null;
  return { id: `tm-${e.id}`, title: e.name, type, date, time: e.dates.start.localTime?.slice(0, 5) ?? null, venue: v.name, ...at, url: e.url };
}

export function fromSeatGeek(e) {
  const tax = (e.taxonomies ?? []).map((t) => t.name);
  const type = tax.includes('concert') ? 'music' : tax.includes('sports') ? 'sports' : null;
  const at = coords(e.venue?.location?.lat, e.venue?.location?.lon);
  const date = e.datetime_local?.slice(0, 10);
  if (!type || !at || !date) return null;
  return { id: `sg-${e.id}`, title: e.title, type, date, time: e.time_tbd ? null : e.datetime_local.slice(11, 16), venue: e.venue.name, ...at, url: e.url };
}

// The same game or show often appears on both sites. Keep Ticketmaster's copy.
// shortcut: "same" = same day, same type, venues within ~300 m; two different shows at neighbouring venues on one night would merge. Upgrade to title matching if that shows up.
export function merge(tm, sg) {
  const near = (a, b) => Math.abs(a.lat - b.lat) < 0.003 && Math.abs(a.lon - b.lon) < 0.004;
  const byDay = Map.groupBy(tm, (e) => e.date + e.type);
  const unique = (list) => [...new Map(list.map((e) => [e.id, e])).values()];
  return [...unique(tm), ...unique(sg).filter((e) => !(byDay.get(e.date + e.type) ?? []).some((t) => near(t, e)))]
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
}

async function ticketmaster(key) {
  const out = [];
  // Ticketmaster stops paging at 1,000 results per query, so ask one month at a time.
  for (let from = new Date(); from < END; ) {
    const next = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
    const to = next < END ? next : END;
    for (let page = 0; ; page++) {
      const q = new URLSearchParams({
        apikey: key, geoPoint: '9yuwrvcuq' /* geohash of KC.lat, KC.lon */, radius: RADIUS_MI, unit: 'miles',
        classificationName: 'music,sports', size: 200, page, sort: 'date,asc',
        startDateTime: from.toISOString().slice(0, 19) + 'Z', endDateTime: to.toISOString().slice(0, 19) + 'Z',
      });
      const j = await getJSON(`https://app.ticketmaster.com/discovery/v2/events.json?${q}`);
      out.push(...(j._embedded?.events ?? []).map(fromTicketmaster));
      await sleep(550); // Ticketmaster's docs give 2 or 5 requests a second; stay under 2
      if (page + 1 >= (j.page?.totalPages ?? 0)) break;
      if ((page + 2) * 200 > 1000) { console.warn(`Ticketmaster: over 1,000 events from ${from.toISOString().slice(0, 7)}, some were skipped`); break; }
    }
    from = to;
  }
  return out.filter(Boolean);
}

async function seatgeek(clientId) {
  const out = [];
  for (const taxonomy of ['concert', 'sports']) {
    for (let page = 1; ; page++) {
      const q = new URLSearchParams({
        client_id: clientId, lat: KC.lat, lon: KC.lon, range: `${RADIUS_MI}mi`, 'taxonomies.name': taxonomy,
        'datetime_local.gte': new Date().toISOString().slice(0, 10), 'datetime_local.lte': '2027-12-31T23:59:59',
        per_page: 500, page, sort: 'datetime_local.asc',
      });
      const j = await getJSON(`https://api.seatgeek.com/2/events?${q}`);
      out.push(...(j.events ?? []).map(fromSeatGeek));
      if (page * 500 >= (j.meta?.total ?? 0)) break;
    }
  }
  return out.filter(Boolean);
}

async function main() {
  const { TICKETMASTER_KEY, SEATGEEK_CLIENT_ID } = process.env;
  if (!TICKETMASTER_KEY && !SEATGEEK_CLIENT_ID) throw new Error('Set TICKETMASTER_KEY and/or SEATGEEK_CLIENT_ID');
  // A failed source throws, so events.json is never overwritten with partial data.
  const tm = TICKETMASTER_KEY ? await ticketmaster(TICKETMASTER_KEY) : (console.warn('No TICKETMASTER_KEY, skipping Ticketmaster'), []);
  const sg = SEATGEEK_CLIENT_ID ? await seatgeek(SEATGEEK_CLIENT_ID) : (console.warn('No SEATGEEK_CLIENT_ID, skipping SeatGeek'), []);
  const events = merge(tm, sg);
  await writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), events }, null, 1) + '\n');
  console.log(`Ticketmaster ${tm.length}, SeatGeek ${sg.length}, saved ${events.length} after removing duplicates`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
