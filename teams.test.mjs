// Run: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { teamOf, teamsIn, coverage } from './teams.mjs';

const sports = (title) => ({ type: 'sports', title });

test('matches titles from each source to a team', () => {
  assert.equal(teamOf(sports('New England Patriots at Kansas City Chiefs')).id, 'chiefs'); // ESPN
  assert.equal(teamOf(sports('Chiefs vs Broncos')).id, 'chiefs'); // Ticketmaster style
  assert.equal(teamOf(sports('Detroit Tigers at Kansas City Royals')).id, 'royals'); // MLB
  assert.equal(teamOf(sports('Austin FC at Sporting Kansas City')).id, 'sporting');
  assert.equal(teamOf(sports('Portland Thorns at Kansas City Current')).id, 'current');
  assert.equal(teamOf(sports('Wichita Thunder at Kansas City Mavericks')).id, 'mavericks');
  assert.equal(teamOf(sports('Baylor Bears at Kansas Jayhawks')).id, 'jayhawks');
  assert.equal(teamOf(sports('Omaha Mavericks at Kansas City Roos')).id, 'roos'); // Omaha's nickname isn't KC's Mavericks
});

test('ignores concerts and unrelated games', () => {
  assert.equal(teamOf({ type: 'music', title: 'Royals tribute night' }), null);
  assert.equal(teamOf(sports('Monster Jam')), null);
});

test('every event in the real data that names a KC team gets a button', () => {
  const { events } = JSON.parse(readFileSync(new URL('./events.json', import.meta.url)));
  const ids = teamsIn(events).map((t) => t.id);
  for (const id of ['royals', 'jayhawks', 'roos', 'mavericks']) assert.ok(ids.includes(id), id); // Mavericks come from the Cable Dahmer Arena calendar
});

test('coverage line counts teams and names the last month', () => {
  const ev = [{ type: 'sports', title: 'Chiefs vs Broncos', venue: 'Arrowhead', date: '2026-12-20' },
    { type: 'music', title: 'Show', venue: 'Folly Theater', date: '2027-09-03' }];
  assert.match(coverage(ev), /^Covers 1 KC-area team and local concert venues through Sep 2027,/);
  assert.equal(coverage([]), '');
});

test('the Utah Royals at the Current count as a Current game, not a Royals game', () => {
  assert.equal(teamOf({ type: 'sports', title: 'Utah Royals FC at Kansas City Current' })?.id, 'current');
  assert.equal(teamOf({ type: 'sports', title: 'Detroit Tigers at Kansas City Royals' })?.id, 'royals');
});
