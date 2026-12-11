import { test } from 'node:test';
import assert from 'node:assert/strict';
import { venuePhoto, PHOTOS } from './photos.mjs';

test('venue photo links the Commons page and credits the photographer', () => {
  const html = venuePhoto('Knuckleheads');
  assert.match(html, /src="https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/KnuckleHeads_Saloon-East_Bottoms\.jpg\?width=480"/);
  assert.match(html, /href="https:\/\/commons\.wikimedia\.org\/wiki\/File:KnuckleHeads_Saloon-East_Bottoms\.jpg"/);
  assert.match(html, /Joe Smith, CC BY-SA 2\.0/);
  assert.match(venuePhoto('GEHA Field at Arrowhead Stadium'), /FilePath\/Arrowhead_Stadium_\(Kansas_City\)\.jpg/);
  assert.equal(venuePhoto('Somewhere new'), '');
});

test('every photo has a file, photographer and license', () => {
  for (const p of Object.values(PHOTOS)) assert.ok(p.length === 3 && p.every(Boolean));
});
