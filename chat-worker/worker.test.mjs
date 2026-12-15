// Run: node --test   (Gemini and events.json are stubbed; no key needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { eventLines, keepKnownIds } from './worker.mjs';

const env = { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-test', EVENTS_URL: 'https://example.test/events.json',
  ALLOWED_ORIGINS: 'https://jaydeemm.github.io, http://localhost:8765' };
const ask = (body, origin = 'https://jaydeemm.github.io', method = 'POST') => worker.fetch(new Request('https://w.test/', {
  method, headers: { Origin: origin, 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined }), env);

test('event lines are compact and skip empty fields', () => {
  assert.equal(eventLines([{ id: 'mlb-1', date: '2027-05-14', time: null, type: 'music', title: 'Foo Fighters', venue: 'Kauffman Stadium', price: null }]),
    'mlb-1 | Fri, May 14, 2027 | time TBA | concert | Foo Fighters | Kauffman Stadium');
});

test('keeps only event ids that exist, so a made-up id never becomes a link', () => {
  const events = [{ id: 'vkc-118553-2026-12-11' }, { id: 'espn-401906971' }];
  assert.equal(keepKnownIds('Fri · Holiday Choirs · Crown Center [vkc-118553-2026-12-11]\nSun · KU [espn-401906971]\nMade up [espn-999]', events),
    'Fri · Holiday Choirs · Crown Center [vkc-118553-2026-12-11]\nSun · KU [espn-401906971]\nMade up');
});

test('rejects other sites, non-POST, and empty or long questions', async () => {
  assert.equal((await ask({ question: 'hi' }, 'https://evil.test')).status, 403);
  assert.equal((await ask(null, 'https://jaydeemm.github.io', 'GET')).status, 405);
  assert.equal((await ask({ question: '' })).status, 400);
  assert.equal((await ask({ question: 'x'.repeat(301) })).status, 400);
});

test('asks Gemini with the key in a header and the events in the system prompt, and returns the answer', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url) === env.EVENTS_URL) return Response.json({ events: [{ id: 'x-1', date: '2027-05-14', time: '19:00', type: 'music', title: 'Foo Fighters', venue: 'Kauffman Stadium', price: '$80' }] });
    return Response.json({ candidates: [{ content: { parts: [{ text: 'Foo Fighters play Kauffman Stadium on Fri, May 14.' }] } }] });
  });
  const res = await ask({ question: 'When are the Foo Fighters?' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://jaydeemm.github.io');
  assert.deepEqual(await res.json(), { answer: 'Foo Fighters play Kauffman Stadium on Fri, May 14.' });
  const gemini = calls[1];
  assert.match(gemini.url, /models\/gemini-test:generateContent$/);
  assert.equal(gemini.init.headers['x-goog-api-key'], 'test-key');
  assert.ok(!gemini.url.includes('test-key') && !gemini.init.body.includes('test-key')); // key only in the header
  const body = JSON.parse(gemini.init.body);
  assert.match(body.systemInstruction.parts[0].text, /x-1 \| Fri, May 14, 2027 \| 7:00 PM \| concert \| Foo Fighters \| Kauffman Stadium \| \$80/);
  assert.equal(body.contents[0].parts[0].text, 'When are the Foo Fighters?');
});

test('passes on a friendly message when the Gemini quota runs out', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => String(url) === env.EVENTS_URL ? Response.json({ events: [] }) : new Response('quota', { status: 429 }));
  const res = await ask({ question: 'Anything tonight?' });
  assert.equal(res.status, 429);
  assert.match((await res.json()).error, /quota/);
});
