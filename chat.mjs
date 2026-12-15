// "Ask about events" bar shared by both maps. Questions go to the Cloudflare Worker in chat-worker/, which holds the
// Gemini key; nothing secret is in this file. Leave CHAT_URL empty to hide the bar (e.g. before the Worker is deployed).
export const CHAT_URL = 'https://kc-live-chat.kclive.workers.dev/';

const CSS = `
.ask { margin-top: 10px; display: flex; gap: 6px; }
.ask input { flex: 1; min-width: 0; font: inherit; font-size: 13px; color: var(--text); background: rgba(255,255,255,.06);
  border: 1px solid var(--line); border-radius: 10px; padding: 7px 10px; }
.ask input::placeholder { color: var(--muted); }
.ask input:focus-visible, .ask button:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; }
.ask button { font: inherit; font-size: 13px; color: #0b0d14; background: linear-gradient(90deg, #ff4fa3, #2ee6d6); border: 0;
  border-radius: 10px; padding: 7px 12px; cursor: pointer; font-weight: 600; }
.ask button:disabled { opacity: .6; cursor: wait; }
.answer { margin-top: 8px; max-height: 32vh; overflow-y: auto; white-space: pre-wrap; font-size: 13px; line-height: 1.45;
  border-top: 1px solid var(--line); padding-top: 8px; }
.answer { position: relative; padding-right: 30px; }
.answer[hidden] { display: none; }
.answer .x { position: absolute; top: 4px; right: 0; width: 28px; height: 28px; padding: 0; background: none; border: 0; color: var(--muted); font-size: 18px; line-height: 1; cursor: pointer; }
@media (pointer: coarse) { .answer .x { width: 44px; height: 44px; } }
.answer .err { color: #ffb4b4; }
.answer .line:empty { height: .6em; }
.answer .ev { font: inherit; color: inherit; text-align: left; background: none; border: 0; padding: 0; cursor: pointer;
  text-decoration: underline; text-decoration-color: var(--muted); text-underline-offset: 2px; }
.answer .ev:hover, .answer .ev:focus-visible { text-decoration-color: currentColor; }
.answer small { display: block; margin-top: 6px; color: var(--muted); }`;

// Adds the bar to the end of `panel`. onResize runs when the panel's height changes (the 3D view re-pads its camera).
// onPick(id) runs when someone clicks an event line in an answer (the Worker ends those lines with a checked "[id]").
export function mountChat(panel, onResize = () => {}, onPick = null) {
  if (!CHAT_URL) return;
  document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  const form = Object.assign(document.createElement('form'), { className: 'ask' });
  form.innerHTML = '<input name="q" maxlength="300" required autocomplete="off" placeholder="Ask: what’s on Saturday night?" aria-label="Ask a question about the events"><button>Ask</button>';
  const answer = Object.assign(document.createElement('div'), { className: 'answer', hidden: true });
  answer.setAttribute('aria-live', 'polite');
  panel.append(form, answer);

  const close = Object.assign(document.createElement('button'), { type: 'button', className: 'x', textContent: '×' });
  close.setAttribute('aria-label', 'Close answer');
  const hide = () => { if (answer.hidden) return; answer.hidden = true; onResize(); };
  close.addEventListener('click', hide);
  document.getElementById('map')?.addEventListener('pointerdown', hide); // the answer gets out of the way once you use the map
  // kind: 'answer', 'error' or 'wait' (the live region announces "Thinking…" while waiting)
  const show = (text, kind) => {
    answer.hidden = false;
    answer.replaceChildren(close, kind === 'answer' ? answerBody(text, onPick)
      : Object.assign(document.createElement(kind === 'error' ? 'span' : 'div'), { className: kind === 'error' ? 'err' : '', textContent: text }));
    if (kind === 'answer') answer.append(Object.assign(document.createElement('small'), { textContent: 'AI answer from the listed events; it can make mistakes.' }));
    onResize();
  };
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const button = form.querySelector('button');
    const question = form.q.value.trim();
    if (!question) return;
    button.disabled = true; button.textContent = '…';
    show('Thinking…', 'wait');
    try {
      const res = await fetch(CHAT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) });
      const data = await res.json().catch(() => ({}));
      // The Worker's 400/429/503 messages are written for people; anything else gets a plain retry message, never a status code.
      show(data.answer ?? (([400, 429, 503].includes(res.status) && data.error) || 'The answer service had a problem. Try again in a moment.'), data.answer ? 'answer' : 'error');
    } catch { show('Could not reach the chat service. Check your connection and try again.', 'error'); }
    button.disabled = false; button.textContent = 'Ask';
  });
}

// One element per answer line; a line ending in "[id]" becomes a button that shows that event on the map.
export function answerBody(text, onPick) {
  const body = document.createElement('div');
  for (const line of text.split('\n')) {
    const id = line.match(/\[([\w.-]+)\]\s*$/)?.[1];
    const words = line.replace(/[ \t]*\[[\w.-]+\]/g, '').trim();
    const row = Object.assign(document.createElement('div'), { className: 'line' });
    if (id && onPick) {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'ev', textContent: words });
      b.addEventListener('click', () => onPick(id));
      row.append(b);
    } else row.textContent = words;
    body.append(row);
  }
  return body;
}
