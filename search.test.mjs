import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, dateInText, timeInText } from './search.mjs';

const today = '2026-12-21';
const sources = [
  { url: 'https://www.kmbc.com/metallica', title: 'Metallica making tour stop in Kansas City in 2027',
    content: 'Metallica will perform at Arrowhead Stadium in Kansas City on May 29, 2027. Doors open, show at 6 p.m.' },
  { url: 'https://www.kshb.com/broadway', title: 'Broadway season', content: 'SIX at the Music Hall, January 26–31, 2027. The Outsiders at the Music Hall, Feb. 16-21.' },
];

test('dateInText and timeInText read the ways pages write dates and times', () => {
  assert.ok(dateInText('2027-05-29', 'on May 29, 2027'));
  assert.ok(dateInText('2027-09-28', 'Sept. 28 to Oct. 3'));
  assert.ok(dateInText('2027-05-14', 'Dates: 5/14/2027'));
  assert.ok(!dateInText('2027-05-02', 'May 29'));
  assert.equal(timeInText('18:00', 'show at 6 p.m.'), '18:00');
  assert.equal(timeInText('19:30', 'at 7:30 PM'), '19:30');
  assert.equal(timeInText('20:00', 'show at 6 p.m.'), null);
});

test('check keeps a show only when its page names the title, venue and date', () => {
  const [e] = check({ title: 'Metallica', venue: 'GEHA Field at Arrowhead Stadium', date: '2027-05-29', time: '18:00', source: 0 }, sources, today);
  assert.equal(e.id, 'web-metallica-2027-05-29');
  assert.equal(e.time, '18:00');
  assert.equal(e.url, 'https://www.kmbc.com/metallica');
  // Wrong date, wrong venue, a title the page doesn't use, a past date, a made-up source.
  assert.deepEqual(check({ title: 'Metallica', venue: 'GEHA Field at Arrowhead Stadium', date: '2027-05-28', source: 0 }, sources, today), []);
  assert.deepEqual(check({ title: 'Metallica', venue: 'Kauffman Stadium', date: '2027-05-29', source: 0 }, sources, today), []);
  assert.deepEqual(check({ title: 'Metallica M72', venue: 'GEHA Field at Arrowhead Stadium', date: '2027-05-29', source: 0 }, sources, today), []);
  assert.deepEqual(check({ title: 'Metallica', venue: 'GEHA Field at Arrowhead Stadium', date: '2026-05-29', source: 0 }, sources, today), []);
  assert.deepEqual(check({ title: 'Metallica', venue: 'GEHA Field at Arrowhead Stadium', date: '2027-05-29', source: 7 }, sources, today), []);
});

test('check spreads a run over each night, without times', () => {
  const run = check({ title: 'SIX', venue: 'Music Hall', date: '2027-01-26', end: '2027-01-31', time: '19:30', source: 1 }, sources, today);
  assert.deepEqual(run.map((e) => e.date), ['2027-01-26', '2027-01-27', '2027-01-28', '2027-01-29', '2027-01-30', '2027-01-31']);
  assert.ok(run.every((e) => e.time === null));
  // An end date the page doesn't give drops the show, and so does a date that belongs to the next show on the page.
  assert.deepEqual(check({ title: 'The Outsiders', venue: 'Music Hall', date: '2027-02-16', end: '2027-02-25', source: 1 }, sources, today), []);
  const list = [{ url: 'https://www.kmbc.com/list', title: 'Broadway', content: `“The Bodyguard” at Kauffman Center — Jan. 5-10, 2027${' '.repeat(200)}“Six” at Music Hall — Jan. 26-31, 2027` }];
  assert.equal(check({ title: 'The Bodyguard', venue: 'Kauffman Center for the Performing Arts', date: '2027-01-05', end: '2027-01-10', source: 0 }, list, today).length, 6);
  const [six] = check({ title: '“Six” at Music Hall', venue: 'Music Hall', date: '2027-01-26', end: '2027-01-31', source: 0 }, list, today);
  assert.equal(six.title, 'Six');
  assert.equal(six.id, 'web-six-2027-01-26');
  assert.deepEqual(check({ title: 'The Bodyguard', venue: 'Kauffman Center for the Performing Arts', date: '2027-01-26', source: 0 }, list, today), []);
});
