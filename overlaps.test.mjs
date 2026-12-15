// Run: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overlaps, capacity } from './overlaps.mjs';

const ev = (id, date, time, lat, venue = 'Kauffman Stadium') => ({ id, date, time, lat, lon: -94.5, venue });

test('flags events at different venues starting within 3 hours on the same day', () => {
  const pairs = overlaps([ev('chiefs', '2027-09-12', '12:00', 39.04), ev('concert', '2027-09-12', '14:30', 39.09)]);
  assert.deepEqual(pairs.map(([a, b]) => [a.id, b.id]), [['chiefs', 'concert']]);
});

test('ignores same venue, different days, gaps of 3 hours or more, and unknown times', () => {
  assert.equal(overlaps([ev('a', '2027-09-12', '12:00', 39.04), ev('b', '2027-09-12', '13:00', 39.04)]).length, 0);
  assert.equal(overlaps([ev('a', '2027-09-12', '12:00', 39.04), ev('b', '2027-09-13', '12:00', 39.09)]).length, 0);
  assert.equal(overlaps([ev('a', '2027-09-12', '12:00', 39.04), ev('b', '2027-09-12', '15:00', 39.09)]).length, 0);
  assert.equal(overlaps([ev('a', '2027-09-12', '12:00', 39.04), ev('b', '2027-09-12', null, 39.09)]).length, 0);
});

test('only counts overlaps involving a big venue (5,000+ seats)', () => {
  const club = (id, lat) => ev(id, '2027-09-12', '20:00', lat, 'The Bottleneck');
  assert.equal(overlaps([club('a', 39.04), club('b', 39.09)]).length, 0);
  assert.equal(overlaps([club('a', 39.04), ev('royals', '2027-09-12', '19:10', 39.05)]).length, 1);
});

test('looks up approximate capacity, specific names before general ones', () => {
  assert.equal(capacity('GEHA Field at Arrowhead Stadium'), 76416);
  assert.equal(capacity('Kauffman Stadium'), 37903);
  assert.equal(capacity('Kauffman Center for the Performing Arts'), 1800);
  assert.equal(capacity('Some Small Club'), null); // unknown, never a made-up number
});
