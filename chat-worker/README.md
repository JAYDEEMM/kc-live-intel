# KC Live Map chat Worker

A [Cloudflare Worker](https://developers.cloudflare.com/workers/) behind the "Ask" bar on both maps. The page sends a question; the Worker loads the live `events.json`, asks Gemini to answer from that list only, and returns plain text. The Gemini API key lives only in the Worker as a secret, never in the public page.

Limits built in:
- Only `https://jaydeemm.github.io` (and `http://localhost:8765` for testing) may call it from a browser.
- 10 questions a minute per visitor IP.
- Questions of 300 characters at most; visitors can't send their own event data or prompt.
- Uses `gemini-3.5-flash-lite`, which answers in a few seconds; `gemini-3.8-flash` gave the same answers but took about a minute (change `GEMINI_MODEL` in `wrangler.toml`). On a Gemini key with no billing set up, use is free and simply stops at Google's free-tier quota, so it can't cost money. Each question sends the whole event list, roughly 8,000 tokens. Google may use free-tier requests to improve its products; the requests here are public event data plus visitors' questions.

## Deploy

Needs a free Cloudflare account. From this folder:

```bash
npx wrangler login                     # opens a browser to sign in to Cloudflare
npx wrangler deploy                    # prints the Worker's https://…workers.dev address
npx wrangler secret put GEMINI_API_KEY # paste the key when asked; it isn't shown or saved locally
```

Then put the printed address in `CHAT_URL` (currently https://kc-live-chat.kclive.workers.dev/) at the top of [`../chat.mjs`](../chat.mjs). Leaving `CHAT_URL` empty hides the bar.

## Test

`node --test` in `tools/kc-events` runs the Worker's tests with Gemini stubbed, so no key is needed.
