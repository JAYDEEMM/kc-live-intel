// Shared by 3d.html and its tests: same-day overlaps between venues, and approximate venue capacity.

const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const place = (e) => `${e.lat},${e.lon}`;

// Pairs of events at different venues on the same day whose start times are within `hours` of each other,
// where at least one venue holds `bigCrowd` or more: two club shows on one night isn't news, a club show
// during a Royals game is. Events without a start time are skipped: we can't say they overlap.
export function overlaps(events, hours = 3, bigCrowd = 5000) {
  const pairs = [];
  for (const day of Map.groupBy(events.filter((e) => e.time), (e) => e.date).values()) {
    for (let i = 0; i < day.length; i++) {
      for (let j = i + 1; j < day.length; j++) {
        const [a, b] = [day[i], day[j]];
        if (place(a) !== place(b) && Math.abs(minutes(a.time) - minutes(b.time)) < hours * 60
          && Math.max(capacity(a.venue), capacity(b.venue)) >= bigCrowd) pairs.push([a, b]);
      }
    }
  }
  return pairs;
}

// Approximate seated capacity from public figures. First match wins, so specific names go before general ones.
// shortcut: unknown venues (most small clubs Ticketmaster will add) get 1,500; add rows as big venues show up.
const CAPACITY = [
  ['arrowhead', 76416], ['kauffman center', 1800], ['kauffman stadium', 37903], ["children's mercy park", 18467],
  ['cpkc stadium', 11500], ['booth', 47233], ['allen fieldhouse', 16300], ['swinney', 1500], ['t-mobile center', 18972],
  ['starlight', 7958], ['azura', 18000], ['cable dahmer', 5800], ['midland', 3000], ['uptown theater', 1700],
  ['folly', 1078], ['granada', 900], ['bottleneck', 350], ['knuckleheads', 1000],
];
export const capacity = (venue) => CAPACITY.find(([name]) => venue.toLowerCase().includes(name))?.[1] ?? 1500;
