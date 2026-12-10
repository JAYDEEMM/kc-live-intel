// Run: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromTicketmaster, fromSeatGeek, fromMlb, fromEspn, central, merge } from './fetch.mjs';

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
