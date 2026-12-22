// Run: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromTicketmaster, fromSeatGeek, fromMlb, fromEspn, fromTribe, fromArena, arenaPagePrice, fromVisitKc, keepIds, starlightSeason, addFound, getJSON, fromJamBase, visitKcPageTimes, visitKcPagePrice, priceFromText, cleanPrice, central, merge } from './fetch.mjs';

const tmEvent = {
  id: 'A1', name: 'Chiefs vs Broncos', url: 'https://tm.example/A1',
  classifications: [{ segment: { name: 'Sports' } }],
  dates: { start: { localDate: '2027-09-12', localTime: '12:00:00' } },
  _embedded: { venues: [{ name: 'GEHA Field at Arrowhead Stadium', location: { latitude: '39.0489', longitude: '-94.4839' } }] },
};
const sgEvent = {
  id: 9, title: 'Denver Broncos at Kansas City Chiefs', url: 'https://sg.example/9',
  taxonomies: [{ name: 'sports' }, { name: 'nfl' }], datetime_local: '2027-09-12T12:00:00', time_tbd: false,
  venue: { name: 'Arrowhead Stadium', location: { lat: 39.049, lon: -94.484 } },
};

test('parses a Ticketmaster event', () => {
  assert.deepEqual(fromTicketmaster(tmEvent), {
    id: 'tm-A1', title: 'Chiefs vs Broncos', type: 'sports', date: '2027-09-12', time: '12:00',
    venue: 'GEHA Field at Arrowhead Stadium', lat: 39.0489, lon: -94.4839, url: 'https://tm.example/A1',
  });
});

test('drops events with no map location or an unknown category', () => {
  assert.equal(fromTicketmaster({ ...tmEvent, _embedded: { venues: [{ name: 'TBA', location: {} }] } }), null);
  assert.equal(fromTicketmaster({ ...tmEvent, classifications: [{ segment: { name: 'Miscellaneous' } }] }), null);
  assert.equal(fromSeatGeek({ ...sgEvent, taxonomies: [{ name: 'theater' }] }), null);
  assert.equal(fromSeatGeek({ ...sgEvent, title: 'VIP Tailgate Party: San Francisco 49ers at Kansas City Chiefs' }), null);
  assert.equal(fromSeatGeek({ ...sgEvent, title: '2027 Group/Suite Deposit' }), null);
});

test('parses a SeatGeek event and hides a time that is not set yet', () => {
  assert.equal(fromSeatGeek(sgEvent).type, 'sports');
  assert.equal(fromSeatGeek({ ...sgEvent, time_tbd: true }).time, null);
});

test('merge keeps one copy of a game listed on both sites, and keeps different events', () => {
  const tm = fromTicketmaster(tmEvent);
  const sg = fromSeatGeek(sgEvent);
  const otherVenue = { ...sg, id: 'sg-10', lat: 39.0514, lon: -94.4805 + 0.05 };
  const otherDay = { ...sg, id: 'sg-11', date: '2027-09-13' };
  assert.deepEqual(merge([tm, tm], [sg, otherVenue, otherDay]).map((e) => e.id), ['tm-A1', 'sg-10', 'sg-11']);
});

test('converts UTC to Kansas City time, including across midnight and daylight saving', () => {
  assert.deepEqual(central('2027-07-04T01:10:00Z'), { date: '2027-07-03', time: '20:10' });
  assert.deepEqual(central('2027-01-15T01:00:00Z'), { date: '2027-01-14', time: '19:00' });
});

const mlbGame = (pk, venueId = 7, homeId = 118) => ({
  gamePk: pk, gameDate: '2027-04-10T18:10:00Z', venue: { id: venueId }, status: {},
  teams: { home: { team: { id: homeId } }, away: { team: { name: 'Detroit Tigers' } } },
});

test('keeps Royals home games at Kauffman, drops road and spring-training games', () => {
  assert.equal(fromMlb(mlbGame(1)).title, 'Detroit Tigers at Kansas City Royals');
  assert.equal(fromMlb(mlbGame(1)).time, '13:10');
  assert.equal(fromMlb(mlbGame(2, 2530)), null);
  assert.equal(fromMlb(mlbGame(3, 7, 116)), null);
});

test('keeps ESPN home games only, at the team venue', () => {
  const team = { id: '12', venue: 'GEHA Field at Arrowhead Stadium', lat: 39.0489, lon: -94.4839 };
  const game = (homeId) => ({ id: '5', name: 'Broncos at Chiefs', date: '2027-09-12T17:00Z', links: [{ href: 'https://espn.example/5' }],
    competitions: [{ competitors: [{ homeAway: 'home', team: { id: homeId } }, { homeAway: 'away', team: { id: '7' } }] }] });
  assert.equal(fromEspn(game('12'), team).venue, 'GEHA Field at Arrowhead Stadium');
  assert.equal(fromEspn(game('7'), team), null);
});

test('merge keeps both games of a doubleheader from one source', () => {
  assert.equal(merge([fromMlb(mlbGame(1)), fromMlb(mlbGame(2))]).length, 2);
});

const granada = { id: 'granada', venue: 'The Granada', lat: 38.9617, lon: -95.2361 };
test('venue feed (Events Calendar): unescapes titles, treats midnight as no time, skips non-music and canceled', () => {
  const e = fromTribe({ id: 7, title: 'Rock &#038; Roll &#8211; Night', start_date: '2027-01-02 20:30:00', url: 'https://www.thegranada.com/e/7', categories: [] }, granada);
  assert.deepEqual(e, { id: 'granada-7-2027-01-02', title: 'Rock & Roll – Night', type: 'music', date: '2027-01-02', time: '20:30', price: null,
    venue: 'The Granada', lat: 38.9617, lon: -95.2361, url: 'https://www.thegranada.com/e/7' });
  assert.equal(fromTribe({ id: 8, title: 'Show', start_date: '2027-01-03 00:00:00', url: 'http://x' }, granada).time, null);
  assert.equal(fromTribe({ id: 8, title: 'Show', start_date: '2027-01-03 00:00:00', url: 'http://x' }, granada).url, null);
  assert.equal(fromTribe({ id: 9, title: 'Pinocchio', start_date: '2027-02-20 19:00:00', categories: [{ slug: 'dance' }] }, granada), null);
  assert.equal(fromTribe({ id: 10, title: 'Big Show – Canceled', start_date: '2027-02-21 19:00:00' }, granada), null);
});

const card = (id, title, venue) => ({ type: 'event',
  content: `<div id="post-${id}" class="post-${id} event"><a href="https://www.visitkc.com/events/type/concerts/"></a><a href="https://www.visitkc.com/events/x-${id}/"><span>Dec 11</span><span>Concerts</span><h3>${title}</h3><p>${venue}</p></a></div>` });
test('Visit KC: dates from headers, coords from markers or another card at the venue, team names mapped to the stadium', () => {
  const pages = [{
    posts: [{ type: 'header', date: 'Friday, December 11, 2026' }, card(1, 'Holiday Choirs', 'Crown Center'), card(2, 'Carols &amp; Cocoa', 'Crown Center'),
      { type: 'header', date: 'Friday, May 14, 2027' }, card(3, 'Foo Fighters', 'Kansas City Royals'), card(4, 'Nowhere Show', 'Unknown Hall')],
    markers: [{ postId: 1, lat: 39.0824, lng: -94.5826 }, { postId: 3, lat: 39.0510, lng: -94.4806 }],
  }];
  const out = fromVisitKc(pages);
  assert.deepEqual(out.map((e) => [e.id, e.title, e.date, e.venue, e.lat]), [
    ['vkc-1-2026-12-11', 'Holiday Choirs', '2026-12-11', 'Crown Center', 39.0824],
    ['vkc-2-2026-12-11', 'Carols & Cocoa', '2026-12-11', 'Crown Center', 39.0824], // borrowed from card 1
    ['vkc-3-2027-05-14', 'Foo Fighters', '2027-05-14', 'Kauffman Stadium', 39.0517], // team name -> stadium
  ]); // card 4 has no coordinates anywhere, so it's dropped
  assert.equal(out[0].url, 'https://www.visitkc.com/events/x-1/');
});

test('show times: "Show at 7:30pm" in venue feed text, and Visit KC show pages', () => {
  const e = fromTribe({ id: 11, title: 'Band', start_date: '2027-03-01 00:00:00', all_day: true,
    description: '<p>Doors at 6:30pm</p><p>Show at 7:30 p.m.</p>' }, granada);
  assert.equal(e.time, '19:30');
  assert.equal(fromTribe({ id: 12, title: 'Band', start_date: '2027-03-01 00:00:00', all_day: true, description: 'Doors at 7pm' }, granada).time, null);
  assert.equal(fromTribe({ id: 13, title: 'Band', start_date: '2027-03-01 00:00:00', description: 'Show at 12pm' }, granada).time, '12:00');

  const repeating = '<script type="application/ld+json">{"startDate": "2026-12-17T19:00:00"}</script>'
    + '<div>December 18, 2026</div><span>@7:00pm</span><div>December 19, 2026</div><span>@2:00pm</span>';
  assert.deepEqual(visitKcPageTimes(repeating), { '2026-12-18': '19:00', '2026-12-19': '14:00', '*': '19:00' });
  assert.deepEqual(visitKcPageTimes('{"startDate": "2026-11-27T00:00:00"}'), {}); // midnight = no time
});

test('ticket prices: venue feed cost field, description text, and Visit KC admission', () => {
  assert.equal(fromTribe({ id: 14, title: 'Jazz', start_date: '2027-03-01 19:30:00', cost: '$33.50 - $73.50' }, granada).price, '$33.50–$73.50');
  assert.equal(priceFromText('Doors at 7pm // Show at 8pm Advance Tickets: $30 // Day of Show: $35'), '$30–$35');
  assert.equal(priceFromText('Show at 9pm $8 cover at the door'), '$8');
  assert.equal(priceFromText('Advance Tickets: $15 // Day of Show: $15'), '$15');
  assert.equal(priceFromText('Show at 8pm. $1 from every sale goes to charity.'), null); // not next to a ticket word
  assert.equal(cleanPrice('Prices vary depending on seating section and date of performance'), null);
  assert.equal(cleanPrice('FREE'), 'Free');
  assert.equal(cleanPrice('$25-45'), '$25–$45');
  assert.equal(cleanPrice('$42.5 – $67'), '$42.50–$67');
  assert.equal(cleanPrice('$39.50–$74.50'), '$39.50–$74.50');
  assert.equal(visitKcPagePrice('{"crm_event_times":"8pm","crm_event_admission":"$33-73","crm_event_hostname":""}'), '$33–$73');
  assert.equal(visitKcPagePrice('{"crm_event_admission":""}'), null);
});

test('arena calendar: category picks the type, time from the start, other categories skipped', () => {
  const tmc = { id: 'tmc', venue: 'T-Mobile Center', lat: 39.1, lon: -94.58, music: ['3', '4', '5'], sports: ['2'] };
  assert.deepEqual(fromArena({ EventID: '2153', Title: 'Trans-Siberian Orchestra', StartDateTime: '2026-12-29T15:00:00.0000000', Category: '5', URL: 'https://www.t-mobilecenter.com/events/detail/tso2026' }, tmc),
    { id: 'tmc-2153-2026-12-29-1500', title: 'Trans-Siberian Orchestra', type: 'music', date: '2026-12-29', time: '15:00', venue: 'T-Mobile Center', lat: 39.1, lon: -94.58, url: 'https://www.t-mobilecenter.com/events/detail/tso2026' });
  assert.equal(fromArena({ EventID: '1', Title: 'Big 12 Men', StartDateTime: '2027-03-13T00:00:00', Category: '2', URL: 'https://x' }, tmc).type, 'sports');
  assert.equal(fromArena({ EventID: '1', Title: 'Big 12 Men', StartDateTime: '2027-03-13T00:00:00', Category: '2', URL: 'https://x' }, tmc).time, null);
  assert.equal(fromArena({ EventID: '2153', Title: 'Trans-Siberian Orchestra', StartDateTime: '2026-12-29T19:30:00', Category: '5' }, tmc).id, 'tmc-2153-2026-12-29-1930'); // second performance stays separate
  assert.equal(fromArena({ EventID: '2', Title: 'Disney On Ice', StartDateTime: '2027-01-08T19:00:00', Category: '6' }, tmc), null);
});

test('arena page price: only the structured price field, empty means none', () => {
  assert.equal(arenaPagePrice('"availability": "https://schema.org/InStock",\n\t\t\t"price": "$15 donation at the door",'), '$15 donation at the door');
  assert.equal(arenaPagePrice('"price": "", "priceCurrency": "US" … Group Tickets Full Price $106.00 $96.00'), null);
  assert.equal(arenaPagePrice('donating $1 per ticket to charity'), null);
});

test('keepIds keeps the published Visit KC id when a show is renumbered', () => {
  const url = 'https://www.visitkc.com/events/holiday-choirs/';
  const previous = [{ id: 'vkc-118591-2026-12-16', url, date: '2026-12-16' }, { id: 'tmc-1-2026-12-16', url, date: '2026-12-16' }];
  const fresh = [{ id: 'vkc-118553-2026-12-16', url, date: '2026-12-16' }, { id: 'vkc-118553-2026-12-17', url, date: '2026-12-17' }];
  assert.deepEqual(keepIds(fresh, previous).map((e) => e.id), ['vkc-118591-2026-12-16', 'vkc-118553-2026-12-17']);
});

test('starlightSeason lists 8 performances a show, matinees on the weekend', () => {
  const s = starlightSeason();
  assert.equal(s.length, 32);
  const wiz = s.filter((e) => e.title === 'The Wiz').map((e) => `${e.date} ${e.time}`);
  assert.deepEqual(wiz, ['2027-06-15 20:00', '2027-06-16 20:00', '2027-06-17 20:00', '2027-06-18 20:00',
    '2027-06-19 14:00', '2027-06-19 20:00', '2027-06-20 14:00', '2027-06-20 20:00']);
  assert.equal(s.filter((e) => e.title === '& Juliet').at(-1).date, '2027-10-03');
  assert.equal(new Set(s.map((e) => e.id)).size, 32);
});

test('addFound drops a web find a feed already lists, but keeps a different show in the same building', () => {
  const at = { lat: 39.0489, lon: -94.4839 };
  const kc = { lat: 39.093669, lon: -94.588689 };
  const feed = [{ id: 'sg-1', title: 'Metallica with Limp Bizkit and Avatar', date: '2027-05-29', time: '18:00', ...at },
    { id: 'vkc-1', title: 'The Kansas City Symphony Presents: Tchaikovsky', date: '2027-01-08', time: '20:00', ...kc }];
  const found = [{ id: 'web-metallica', title: 'Metallica M72 World Tour', date: '2027-05-29', time: '18:00', ...at },
    { id: 'web-bodyguard', title: 'The Bodyguard', date: '2027-01-08', time: null, ...kc }];
  assert.deepEqual(addFound(feed, found).map((e) => e.id), ['web-bodyguard', 'vkc-1', 'sg-1']);
});

test('getJSON tries once more when a site answers with an HTML page', async () => {
  const real = globalThis.fetch;
  const replies = ['<!DOCTYPE html><html></html>', '{"events":[]}'];
  globalThis.fetch = async () => new Response(replies.shift(), { status: 200 });
  try { assert.deepEqual(await getJSON('https://example.test/feed'), { events: [] }); } finally { globalThis.fetch = real; }
});

test('parses a JamBase concert with its primary ticket link, and skips cancelled shows', () => {
  const jb = { identifier: 'jambase:123', name: 'Remi Wolf', startDate: '2027-05-11T20:00:00', eventStatus: 'scheduled', url: 'https://www.jambase.com/show/remi-wolf',
    location: { name: 'The Truman', geo: { latitude: 39.0876, longitude: -94.5761 } },
    offers: [{ category: 'ticketingLinkSecondary', url: 'https://resale.example/x' },
      { category: 'ticketingLinkPrimary', url: 'https://tickets.example/remi', priceSpecification: { minPrice: 35, maxPrice: 55 } }] };
  assert.deepEqual(fromJamBase(jb), { id: 'jb-123', title: 'Remi Wolf', type: 'music', date: '2027-05-11', time: '20:00', price: '$35–$55',
    venue: 'The Truman', lat: 39.0876, lon: -94.5761, url: 'https://tickets.example/remi' });
  assert.equal(fromJamBase({ ...jb, offers: [] }).url, 'https://www.jambase.com/show/remi-wolf');
  assert.equal(fromJamBase({ ...jb, offers: [{ category: 'ticketingLinkPrimary', url: 'http://venue.example/' }] }).url, 'https://www.jambase.com/show/remi-wolf');
  const priced = (minPrice, maxPrice) => fromJamBase({ ...jb, offers: [{ ...jb.offers[1], priceSpecification: { minPrice, maxPrice } }] }).price;
  assert.equal(priced('10.00', '20.00'), '$10–$20');
  assert.equal(priced('30.25', '30.25'), '$30.25');
  assert.equal(priced('42.5', null), '$42.50');
  assert.equal(fromJamBase({ ...jb, startDate: '2027-05-11T00:00:00' }).time, null);
  assert.equal(fromJamBase({ ...jb, eventStatus: 'cancelled' }), null);
});
