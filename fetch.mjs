// Pulls Kansas City-area music and sports events into events.json: Ticketmaster, SeatGeek and JamBase when keys are set,
// keyless pro and college schedules from MLB and ESPN, and keyless concerts from Visit KC and venue websites
// (including the T-Mobile Center and Cable Dahmer Arena calendars).
// Usage: [TICKETMASTER_KEY=...] [SEATGEEK_CLIENT_ID=...] [JAMBASE_KEY=...] node fetch.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const KC = { lat: 39.0997, lon: -94.5786 };
const RADIUS_MI = 50;
const END = new Date('2028-01-01T06:00:00Z'); // midnight Dec 31 2027, Central time
const OUT = new URL('./events.json', import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, headers = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'KCLiveIntel/1.0 (+https://github.com/JAYDEEMM/kc-live-intel)', ...headers } });
    if (res.status === 429 && attempt < 3) { await sleep(2000 * (attempt + 1)); continue; }
    if (!res.ok) {
      // The start of the reply says why (bad key vs bot block); keys are cut out in case a reply echoes them.
      const why = (await res.text().catch(() => '')).replace(/(client_id|apikey|key)=[^&"\s]*/gi, '$1=…').replace(/\s+/g, ' ').slice(0, 200);
      throw new Error(`HTTP ${res.status} from ${url.split('?')[0]}: ${why}`); // never log the key
    }
    return res;
  }
}
// Some sites (the Folly) now and then answer with an HTML page instead of JSON; one retry after a pause gets the data.
export const getJSON = async (url, headers) => {
  try { return await (await get(url, headers)).json(); } catch (err) {
    if (!(err instanceof SyntaxError)) throw err;
    await sleep(5000);
    return (await get(url, headers)).json();
  }
};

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
  // Add-ons sold as listings (tailgates, parking, deposits) are not shows.
  if (!type || !at || !date || /tailgate|parking|deposit/i.test(e.title)) return null;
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

// Keyless concerts. Titles from WordPress come HTML-escaped.
const unescape = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Venue websites running The Events Calendar for WordPress, which has a public JSON API.
// shortcut: every show is typed 'music'; the Folly also hosts the odd comedy or dance night. Use the feed's categories if that matters.
const VENUE_FEEDS = [
  { id: 'granada', site: 'https://www.thegranada.com', venue: 'The Granada', lat: 38.9617, lon: -95.2361 },
  { id: 'bottleneck', site: 'https://www.thebottlenecklive.com', venue: 'The Bottleneck', lat: 38.9692, lon: -95.2338 },
  { id: 'folly', site: 'https://www.follytheater.org', venue: 'Folly Theater', lat: 39.0997, lon: -94.5867 },
];

const canceled = (title) => /\bcancel+ed\b/i.test(title);
// "8pm", "7:30 p.m." -> "20:00", "19:30"
const clock24 = (h, m, ap) => `${String((Number(h) % 12) + (/p/i.test(ap) ? 12 : 0)).padStart(2, '0')}:${m ?? '00'}`;
// The Granada and Bottleneck mark shows all-day and put the time in the text: "Doors at 6pm Show at 7pm".
const SHOW_AT = /\bshow\s*(?:starts\s*)?(?:at|@|:)?\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b/i;

// Ticket prices are free text in every source; keep short ones that look like prices, else none.
export const cleanPrice = (s) => {
  const p = unescape(String(s ?? '')).replace(/\s*[-–]\s*/g, '–').replace(/\s+/g, ' ').trim();
  if (/^free$/i.test(p)) return 'Free';
  if (!(p.length <= 40 && /\$\d|\bfree\b/i.test(p))) return null;
  return p.replace(/(\$\d[\d.]*)–(?=\d)/g, '$1–$$').replace(/(\$\d+\.\d)(?!\d)/g, (m) => m + '0'); // one format: $25–$45, $42.50

};
// "Advance Tickets: $30 // Day of Show: $35" -> "$30–$35"; "$10 cover at the door" -> "$10".
// Only amounts next to ticket words count, so "$1 per ticket goes to charity" style asides are ignored.
export function priceFromText(text) {
  const amounts = [...text.matchAll(/(?:tickets?|day of show|door|cover|admission)\s*:?\s*\$(\d+(?:\.\d\d)?)|\$(\d+(?:\.\d\d)?)\s*(?:cover|at the door|adv|advance|dos)\b/gi)]
    .map((m) => Number(m[1] ?? m[2]));
  if (!amounts.length) return /\bfree (?:show|admission|entry)\b/i.test(text) ? 'Free' : null;
  const [lo, hi] = [Math.min(...amounts), Math.max(...amounts)];
  return lo === hi ? `$${lo}` : `$${lo}–$${hi}`;
}
const NOT_MUSIC = /dance|kids|theat|comedy|film/; // Events Calendar category slugs to skip

export function fromTribe(e, feed) {
  const [date, clock] = (e.start_date ?? '').split(' ');
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || canceled(e.title ?? '')) return null;
  if ((e.categories ?? []).some((c) => NOT_MUSIC.test(c.slug))) return null;
  const text = unescape((e.description ?? '').replace(/<[^>]+>/g, ' '));
  const said = text.match(SHOW_AT);
  const time = said ? clock24(...said.slice(1))
    : e.all_day || !clock || clock.startsWith('00:00') ? null : clock.slice(0, 5); // midnight = no time given
  const price = cleanPrice(e.cost) ?? priceFromText(text);
  return { id: `${feed.id}-${e.id}-${date}`, title: unescape(e.title), type: 'music', date, time, price,
    venue: feed.venue, lat: feed.lat, lon: feed.lon, url: e.url?.startsWith('https://') ? e.url : null };
}

// T-Mobile Center and Cable Dahmer Arena publish a month calendar as JSON at /events/calendar/YYYY/M (robots.txt allows it).
// shortcut: categories are mapped by hand; T-Mobile Center files some concerts under "Other" (5) and Cable Dahmer's
// "Live Entertainment" (1) includes comedy, which shows as a concert. Re-check the lists if a site changes its categories.
// Starlight's 2027 Broadway season, typed in from its announcement: its site refuses our fetcher.
// Every show runs Tuesday to Sunday, nightly plus 2 PM on Saturday and Sunday.
// shortcut: hand-entered, so date changes won't show up; switch to a feed if Starlight's site allows us in.
const STARLIGHT_URL = 'https://www.kcstarlight.com/blog/2027-broadway-season-kansas-city';
const STARLIGHT_2027 = [
  ['the-wiz', 'The Wiz', '2027-06-15', '20:00'],
  ['les-miserables', 'Les Misérables', '2027-07-06', '20:00'],
  ['mary-poppins', "Disney's Mary Poppins", '2027-08-03', '20:00'],
  ['and-juliet', '& Juliet', '2027-09-28', '19:30'],
];
export function starlightSeason() {
  return STARLIGHT_2027.flatMap(([slug, title, opening, night]) => Array.from({ length: 6 }, (_, i) => {
    const date = new Date(Date.parse(`${opening}T12:00Z`) + i * 864e5).toISOString().slice(0, 10);
    return [...(i >= 4 ? ['14:00'] : []), night].map((time) => ({ id: `star-${slug}-${date}-${time.replace(':', '')}`, title, type: 'music',
      date, time, venue: 'Starlight Theatre', lat: 39.006964, lon: -94.531507, url: STARLIGHT_URL }));
  }).flat());
}

const ARENA_FEEDS = [
  { id: 'tmc', site: 'https://www.t-mobilecenter.com', venue: 'T-Mobile Center', lat: 39.097171, lon: -94.581025, music: ['3', '4', '5'], sports: ['2'] },
  { id: 'cda', site: 'https://www.cabledahmerarena.com', venue: 'Cable Dahmer Arena', lat: 39.03986, lon: -94.3575, music: ['1'], sports: ['3', '4', '5'] },
];

export function fromArena(e, feed) {
  const cats = String(e.Category ?? '').split(',').map((c) => c.trim());
  const type = cats.some((c) => feed.sports.includes(c)) ? 'sports' : cats.some((c) => feed.music.includes(c)) ? 'music' : null;
  const [date, clock] = String(e.StartDateTime ?? '').split('T');
  if (!type || !/^\d{4}-\d\d-\d\d$/.test(date) || canceled(e.Title ?? '')) return null;
  const time = clock && !clock.startsWith('00:00') ? clock.slice(0, 5) : null; // midnight = no time given
  // A show with two performances a day (3:00 and 7:30) is listed once per performance; the time keeps their ids apart.
  return { id: `${feed.id}-${e.EventID}-${date}${time ? `-${time.replace(':', '')}` : ''}`, title: unescape(String(e.Title)).trim(), type, date, time,
    venue: feed.venue, lat: feed.lat, lon: feed.lon, url: e.URL?.startsWith('https://') ? e.URL : null };
}

// The show page's structured data has a "price" field, usually empty. Only that field counts: the pages also print
// group-sales tables and charity asides ("$1 per ticket goes to…") that aren't the ticket price.
export const arenaPagePrice = (page) => cleanPrice(unescape(page.match(/"price"\s*:\s*"([^"]+)"/)?.[1] ?? ''));

async function arenaFeed(feed, today) {
  const out = [];
  for (const d = new Date(`${today.slice(0, 7)}-01T12:00:00Z`); d < END; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const j = await getJSON(`${feed.site}/events/calendar/${d.getUTCFullYear()}/${d.getUTCMonth() + 1}`);
    out.push(...(j.events ?? []).map((e) => fromArena(e, feed)).filter(Boolean));
    await sleep(300);
  }
  for (const url of new Set(out.map((e) => e.url).filter(Boolean))) {
    await sleep(500);
    try {
      const price = arenaPagePrice(await (await get(url)).text());
      for (const e of out) if (e.url === url) e.price = price;
    } catch (err) { console.warn(`${feed.venue} show page failed (${err.message}), leaving its price blank`); }
  }
  return out;
}

async function venueFeed(feed, today) {
  const out = [];
  let url = `${feed.site}/wp-json/tribe/events/v1/events?per_page=50&start_date=${today}&end_date=2027-12-31%2023:59:59`;
  while (url) {
    const j = await getJSON(url);
    out.push(...(j.events ?? []).map((e) => fromTribe(e, feed)));
    url = j.next_rest_url;
  }
  return out.filter(Boolean);
}

// Visit KC's concert listing. Each page is a run of date headers, each followed by event cards (HTML),
// plus map markers with coordinates for most cards. Cards without a marker borrow coordinates from
// another card at the same venue, otherwise they're dropped.
// Visit KC sometimes lists the host team instead of the stadium; pin those on the stadium the sports data uses.
// Visit KC lists some organisations as venues; place them at the building they perform in.
// shortcut: assumes every Symphony listing is at Kauffman Center (Helzberg Hall); add a title check if outdoor concerts show up.
const KAUFFMAN_CENTER = { venue: 'Kauffman Center for the Performing Arts', lat: 39.093669, lon: -94.588689 };
const VKC_VENUES = { 'Kansas City Royals': KAUFFMAN, 'Kansas City Symphony': KAUFFMAN_CENTER };

export function fromVisitKc(pages) {
  const at = new Map(); // venue name -> coordinates
  const cards = [];
  for (const page of pages) {
    const pins = new Map((page.markers ?? []).map((m) => [m.postId, coords(m.lat, m.lng)]));
    let date = null;
    for (const p of page.posts ?? []) {
      if (p.type === 'header') {
        const m = p.date?.match(/(\w+) (\d+), (\d{4})/);
        date = m && MONTHS.includes(m[1]) ? `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}` : null;
        continue;
      }
      const id = Number(p.content?.match(/\bpost-(\d+)/)?.[1]);
      const text = p.content?.split(/<[^>]+>/).map((t) => unescape(t).trim()).filter(Boolean) ?? [];
      // Card text runs: short date, category, title, venue.
      const [, , title, listed] = text;
      const url = p.content?.match(/href="(https:\/\/www\.visitkc\.com\/events\/(?!type\/)[^"]+)"/)?.[1] ?? null; // first link is the category
      if (!date || !id || !title || !listed || canceled(title)) continue;
      const alias = VKC_VENUES[listed];
      const venue = alias?.venue ?? listed;
      const pin = alias ? { lat: alias.lat, lon: alias.lon } : pins.get(id);
      if (pin) at.set(venue, pin);
      cards.push({ id: `vkc-${id}-${date}`, title, type: 'music', date, time: null, venue, pin, url });
    }
  }
  return cards.map(({ pin, ...e }) => ({ ...e, ...(pin ?? at.get(e.venue)) })).filter((e) => e.lat);
}

// A Visit KC show page: repeating shows list every date as "December 18, 2026 @7:00pm"; single shows carry
// the time in the page's schema.org startDate. Returns date -> "HH:MM", with '*' for the startDate fallback.
export function visitKcPageTimes(page) {
  const times = {};
  const text = unescape(page.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  for (const [, mon, d, y, h, m, ap] of text.matchAll(/\b([A-Z][a-z]+) (\d{1,2}), (\d{4}) @\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b/g)) {
    if (MONTHS.includes(mon)) times[`${y}-${String(MONTHS.indexOf(mon) + 1).padStart(2, '0')}-${d.padStart(2, '0')}`] = clock24(h, m, ap);
  }
  const start = page.match(/"startDate"\s*:\s*"\d{4}-\d\d-\d\dT(\d\d:\d\d)/)?.[1];
  if (start && start !== '00:00') times['*'] = start;
  return times;
}

// The page's admission field, e.g. "$81" or "$33-73", from its analytics data.
export const visitKcPagePrice = (page) => {
  const raw = page.match(/"crm_event_admission"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1];
  try { return raw ? cleanPrice(JSON.parse(`"${raw}"`)) : null; } catch { return null; }
};

// Fills in show times and prices from each show's page, at Visit KC's requested pace. Pages read on earlier
// runs are reused (marked by a time and a price field), so after the first run only new shows cost a request.
async function visitKcDetails(events, previous) {
  const known = new Map(previous.filter((e) => e.time && 'price' in e).map((e) => [e.id, e]));
  const pages = new Map();
  for (const e of events) {
    const k = known.get(e.id);
    Object.assign(e, { time: k?.time ?? null, price: cleanPrice(k?.price) });
    if (!k && e.url) pages.set(e.url, [...(pages.get(e.url) ?? []), e]);
  }
  for (const [url, list] of pages) {
    await sleep(5000);
    try {
      const page = await (await get(url)).text();
      const times = visitKcPageTimes(page);
      const price = visitKcPagePrice(page);
      for (const e of list) Object.assign(e, { time: times[e.date] ?? times['*'] ?? null, price });
    } catch (err) { console.warn(`Visit KC show page failed (${err.message}), leaving its time and price blank`); }
  }
  return events;
}

async function visitKc(previous) {
  const pages = [];
  for (let pg = 1; ; pg++) {
    const j = await getJSON(`https://www.visitkc.com/wp-json/vkc/v1/events?category=concerts&pg=${pg}`);
    pages.push(j);
    const total = Number(String(j.pagination?.page_of ?? '').split(' of ')[1]) || 1;
    if (pg >= total || !(j.posts ?? []).length) break;
    await sleep(5000); // Visit KC's robots.txt asks for 5 seconds between requests
  }
  return visitKcDetails(keepIds(fromVisitKc(pages), previous), previous);
}

// Visit KC sometimes renumbers a show's dates. Keep the id already published so shared links keep working.
export function keepIds(events, previous) {
  const old = new Map(previous.filter((e) => e.id.startsWith('vkc-') && e.url).map((e) => [`${e.url} ${e.date}`, e.id]));
  return events.map((e) => ({ ...e, id: old.get(`${e.url} ${e.date}`) ?? e.id }));
}

// Website sources can break without warning. When one fails, keep its events from the last good run
// instead of failing the whole refresh (sports and the keyed APIs still fail hard, as before).
async function soft(name, prefix, run, previous) {
  try { return await run(); } catch (err) {
    const kept = previous.filter((e) => e.id.startsWith(prefix));
    console.warn(`${name} failed (${err.message}); keeping its ${kept.length} events from the last run`);
    return kept;
  }
}

// The same game or show often appears in more than one source. The first source listed wins.
// shortcut: "same" = same day, same type, venues within ~300 m; two different shows at neighbouring venues on one night would merge. Upgrade to title matching if that shows up.
// A web find (found.json) steps aside when a feed already has that show: same day, same spot, a shared title word.
// Not same spot alone: Kauffman Center's two halls can hold a Broadway show and the Symphony the same night.
const WORDS = (t) => new Set(t.toLowerCase().normalize('NFD').match(/[a-z0-9]{4,}/g) ?? []);
export function addFound(events, found) {
  const near = (a, b) => Math.abs(a.lat - b.lat) < 0.003 && Math.abs(a.lon - b.lon) < 0.004;
  const dupe = (f) => events.some((e) => e.date === f.date && near(e, f) && [...WORDS(f.title)].some((w) => WORDS(e.title).has(w)));
  return [...events, ...found.filter((f) => !dupe(f))].sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
}

// JamBase (free non-commercial plan): its terms want each show linked to its primary ticket link, else its JamBase page.
export function fromJamBase(e) {
  const [date, clock] = (e.startDate ?? '').split('T');
  const at = coords(e.location?.geo?.latitude, e.location?.geo?.longitude);
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !at || e.eventStatus === 'cancelled') return null;
  const p = (e.offers ?? []).find((o) => o.category === 'ticketingLinkPrimary');
  const usd = (n) => (n ? `$${Number(n).toFixed(2).replace(/\.00$/, '')}` : null); // "10.00" -> $10, "42.5" -> $42.50
  const [lo, hi] = [usd(p?.priceSpecification?.minPrice), usd(p?.priceSpecification?.maxPrice)];
  const price = lo && hi && hi !== lo ? `${lo}–${hi}` : lo;
  // The maps only link https; a plain-http ticket link falls back to the show's JamBase page, as its terms allow.
  const url = p?.url?.startsWith('https://') ? p.url : e.url;
  return { id: `jb-${String(e.identifier).replace(/^jambase:/, '')}`, title: e.name, type: 'music', date,
    time: !clock || clock.startsWith('00:00') ? null : clock.slice(0, 5), price, venue: e.location.name, ...at, url };
}

// Calls past the free 1,000 a month are billed, so check what's left first and never use more than JAMBASE_MAX_PAGES a run.
// shortcut: the free plan only lists 6 months ahead; later shows arrive as the window moves.
const JAMBASE_MAX_PAGES = 8;
async function jambase(key) {
  const auth = { Authorization: `Bearer ${key}`, Accept: 'application/json' };
  const q = await getJSON('https://api.data.jambase.com/v3/quota', auth); // free: doesn't count against the quota
  if (q.remainingCalls !== null && q.remainingCalls < 100) throw new Error(`only ${q.remainingCalls} JamBase calls left this month`);
  const out = [];
  for (let page = 1; page <= JAMBASE_MAX_PAGES; page++) {
    const params = new URLSearchParams({ geoLatitude: KC.lat, geoLongitude: KC.lon, geoRadiusAmount: RADIUS_MI, eventType: 'concert',
      eventDateFrom: new Date().toISOString().slice(0, 10), perPage: 100, page });
    const j = await getJSON(`https://api.data.jambase.com/v3/events?${params}`, auth);
    out.push(...(j.events ?? []).map(fromJamBase));
    if (page >= (j.pagination?.totalPages ?? 0)) break;
  }
  return out.filter(Boolean);
}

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
      // SeatGeek caps per_page at 100 whatever we ask, so step by the size it reports.
      if (!j.events?.length || page * (j.meta?.per_page ?? 500) >= (j.meta?.total ?? 0)) break;
    }
  }
  return out.filter(Boolean);
}

async function main() {
  const { TICKETMASTER_KEY, SEATGEEK_CLIENT_ID, JAMBASE_KEY } = process.env;
  // A failed MLB/ESPN fetch throws, so events.json is never overwritten without the team schedules.
  const sports = await sportsSchedules();
  const today = central(new Date().toISOString()).date;
  const previous = await readFile(OUT, 'utf8').then((s) => JSON.parse(s).events).catch(() => []);
  // Ticket APIs fail like websites do (a bad or unapproved key gives 403): keep their last good events, not the whole refresh.
  const tm = TICKETMASTER_KEY ? await soft('Ticketmaster', 'tm-', () => ticketmaster(TICKETMASTER_KEY), previous) : (console.warn('No TICKETMASTER_KEY, skipping Ticketmaster'), []);
  const sg = SEATGEEK_CLIENT_ID ? await soft('SeatGeek', 'sg-', () => seatgeek(SEATGEEK_CLIENT_ID), previous) : (console.warn('No SEATGEEK_CLIENT_ID, skipping SeatGeek'), []);
  const jb = JAMBASE_KEY ? await soft('JamBase', 'jb-', () => jambase(JAMBASE_KEY), previous) : (console.warn('No JAMBASE_KEY, skipping JamBase'), []);
  const venues = [];
  for (const feed of VENUE_FEEDS) venues.push(...await soft(feed.venue, `${feed.id}-`, () => venueFeed(feed, today), previous));
  for (const feed of ARENA_FEEDS) venues.push(...await soft(feed.venue, `${feed.id}-`, () => arenaFeed(feed, today), previous));
  venues.push(...starlightSeason());
  const vkc = await soft('Visit KC', 'vkc-', () => visitKc(previous), previous);
  // Venue feeds before Visit KC: they carry show times, Visit KC doesn't.
  // Shows the weekly web search proposed and a person approved by merging its pull request (see search.mjs).
  // Added after merge(): its same-venue rule would drop a Symphony night at Kauffman Center for a Broadway show next door.
  const found = await readFile('found.json', 'utf8').then((t) => JSON.parse(t).shows).catch(() => []);
  const events = addFound(merge(tm, sg, jb, sports, venues, vkc), found).filter((e) => e.date >= today && e.date <= '2027-12-31');
  await writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), events }, null, 1) + '\n');
  console.log(`Ticketmaster ${tm.length}, SeatGeek ${sg.length}, JamBase ${jb.length}, MLB/ESPN ${sports.length}, venue sites ${venues.length}, Visit KC ${vkc.length}; saved ${events.length} after removing duplicates and past dates`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
