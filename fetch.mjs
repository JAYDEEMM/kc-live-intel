// Pulls Kansas City-area music and sports events into events.json: Ticketmaster and SeatGeek when keys are set,
// plus keyless pro and college schedules from MLB and ESPN.
// Usage: [TICKETMASTER_KEY=...] [SEATGEEK_CLIENT_ID=...] node fetch.mjs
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

// Kansas City wall-clock date and time for a UTC timestamp.
export function central(iso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

// Keyless sports: MLB's public Stats API for the Royals, ESPN's public schedule feeds for everyone else.
const KAUFFMAN = { venue: 'Kauffman Stadium', lat: 39.0517, lon: -94.4803 };
const ESPN_TEAMS = [
  { path: 'football/nfl', id: '12', venue: 'GEHA Field at Arrowhead Stadium', lat: 39.0489, lon: -94.4839 },
  { path: 'soccer/usa.1', id: '186', venue: "Children's Mercy Park", lat: 39.1218, lon: -94.8231 },
  { path: 'soccer/usa.nwsl', id: '20907', venue: 'CPKC Stadium', lat: 39.1136, lon: -94.5695 },
  { path: 'football/college-football', id: '2305', venue: 'David Booth Kansas Memorial Stadium', lat: 38.9634, lon: -95.2459 },
  { path: 'basketball/mens-college-basketball', id: '2305', venue: 'Allen Fieldhouse', lat: 38.9544, lon: -95.2525 },
  { path: 'basketball/womens-college-basketball', id: '2305', venue: 'Allen Fieldhouse', lat: 38.9544, lon: -95.2525 },
  { path: 'basketball/mens-college-basketball', id: '140', venue: 'Swinney Center', lat: 39.0335, lon: -94.5786 },
];

export function fromMlb(g) {
  if (g.teams?.home?.team?.id !== 118 || g.venue?.id !== 7) return null; // Royals at Kauffman only, not spring training
  const { date, time } = central(g.gameDate);
  return { id: `mlb-${g.gamePk}`, title: `${g.teams.away.team.name} at Kansas City Royals`, type: 'sports', date,
    time: g.status?.startTimeTBD ? null : time, ...KAUFFMAN, url: `https://www.mlb.com/gameday/${g.gamePk}` };
}

// shortcut: a "home" game played at a neutral site is pinned at the team's usual venue; rare, fix if one shows up wrong.
export function fromEspn(e, team) {
  const comp = e.competitions?.[0];
  if (comp?.competitors?.find((c) => c.homeAway === 'home')?.team?.id !== team.id) return null;
  const { date, time } = central(e.date);
  return { id: `espn-${e.id}`, title: e.name, type: 'sports', date, time: comp.timeValid === false ? null : time,
    venue: team.venue, lat: team.lat, lon: team.lon, url: e.links?.find((l) => l.href?.startsWith('https://'))?.href ?? null };
}

async function sportsSchedules() {
  const out = [];
  for (const year of [2026, 2027]) {
    const j = await getJSON(`https://statsapi.mlb.com/api/v1/schedule?sportId=1&teamId=118&season=${year}`);
    out.push(...(j.dates ?? []).flatMap((d) => d.games.map(fromMlb)));
  }
  for (const team of ESPN_TEAMS) {
    // Schedules move between "current" and next season as leagues release them, so ask for all three.
    for (const season of ['', '?season=2027', '?season=2028']) {
      const j = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/${team.path}/teams/${team.id}/schedule${season}`);
      out.push(...(j.events ?? []).map((e) => fromEspn(e, team)));
    }
  }
  return out.filter(Boolean);
}

// The same game or show often appears in more than one source. The first source listed wins.
// shortcut: "same" = same day, same type, venues within ~300 m; two different shows at neighbouring venues on one night would merge. Upgrade to title matching if that shows up.
export function merge(...sources) {
  const near = (a, b) => Math.abs(a.lat - b.lat) < 0.003 && Math.abs(a.lon - b.lon) < 0.004;
  const kept = new Map(); // date+type -> events kept so far
  for (const list of sources) {
    const added = [...new Map(list.map((e) => [e.id, e])).values()]
      .filter((e) => !(kept.get(e.date + e.type) ?? []).some((k) => near(k, e)));
    for (const e of added) kept.set(e.date + e.type, [...(kept.get(e.date + e.type) ?? []), e]);
  }
  return [...kept.values()].flat().sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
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
  // A failed source throws, so events.json is never overwritten with partial data.
  const tm = TICKETMASTER_KEY ? await ticketmaster(TICKETMASTER_KEY) : (console.warn('No TICKETMASTER_KEY, skipping Ticketmaster'), []);
  const sg = SEATGEEK_CLIENT_ID ? await seatgeek(SEATGEEK_CLIENT_ID) : (console.warn('No SEATGEEK_CLIENT_ID, skipping SeatGeek'), []);
  const sports = await sportsSchedules();
  const today = central(new Date().toISOString()).date;
  const events = merge(tm, sg, sports).filter((e) => e.date >= today && e.date <= '2027-12-31');
  await writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), events }, null, 1) + '\n');
  console.log(`Ticketmaster ${tm.length}, SeatGeek ${sg.length}, MLB/ESPN ${sports.length}, saved ${events.length} after removing duplicates and past dates`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
