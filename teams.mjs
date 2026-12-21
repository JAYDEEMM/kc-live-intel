// Kansas City-area teams for the shortcut buttons on both maps. Colors are each team's published primary and secondary.
// Matching is by event title, so it works for every source (MLB, ESPN, Ticketmaster, SeatGeek) without changing events.json.
// logo: path on ESPN's logo CDN (the same service the schedules come from), fetched resized to 48 px.
export const TEAMS = [
  { id: 'chiefs', name: 'Chiefs', colors: ['#E31837', '#FFB81C'], logo: 'nfl/500/kc', match: /\bChiefs\b/ },
  { id: 'royals', name: 'Royals', colors: ['#004687', '#BD9B60'], logo: 'mlb/500/kc', match: /(?<!Utah )\bRoyals\b/ }, // not the NWSL's Utah Royals, who visit the Current
  { id: 'sporting', name: 'Sporting KC', colors: ['#91B0D5', '#002F65'], logo: 'soccer/500/186', match: /\bSporting (KC|Kansas City)\b/ },
  { id: 'current', name: 'KC Current', colors: ['#62CBC9', '#CF3339'], logo: 'soccer/500/20907', match: /\b(KC|Kansas City) Current\b/ },
  // shortcut: ECHL colors from memory and no ESPN logo; their home games come from the Cable Dahmer Arena calendar.
  { id: 'mavericks', name: 'Mavericks', colors: ['#00539B', '#EF3E42'], match: /\b(KC|Kansas City) Mavericks\b/ },
  { id: 'jayhawks', name: 'KU Jayhawks', colors: ['#0051BA', '#E8000D'], logo: 'ncaa/500/2305', match: /\bJayhawks\b/ },
  { id: 'roos', name: 'UMKC Roos', colors: ['#005596', '#FFC82E'], logo: 'ncaa/500/140', match: /\b(Kansas City Roos|UMKC)\b/ },
];

export const teamOf = (e) => (e.type === 'sports' && TEAMS.find((t) => t.match.test(e.title))) || null;

// Only teams with at least one event get a button.
export const teamsIn = (events) => TEAMS.filter((t) => events.some((e) => teamOf(e) === t));

// What the data covers, said plainly: Azura and other venues without a readable calendar need Ticketmaster/SeatGeek, which aren't connected yet.
export function coverage(events) {
  if (!events.length) return '';
  const teams = teamsIn(events).length;
  const last = new Date(events.at(-1).date + 'T12:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  return `Covers ${teams} KC-area team${teams === 1 ? '' : 's'} and local concert venues through ${last}, from MLB, ESPN, SeatGeek, JamBase, Visit KC and venue sites. Azura and some other big venues aren't listed yet.`;
}

// Button with the team's logo; falls back to the two-color dot if there is no logo or it fails to load.
export function teamButton(t) {
  const b = document.createElement('button');
  b.className = 'team'; b.textContent = t.name; b.setAttribute('aria-pressed', 'false');
  b.style.setProperty('--a', t.colors[0]); b.style.setProperty('--b', t.colors[1]);
  if (t.logo) {
    const img = new Image(20, 20);
    img.alt = ''; // the button text already names the team
    img.src = `https://a.espncdn.com/combiner/i?img=/i/teamlogos/${t.logo}.png&h=48&w=48`;
    img.onerror = () => { img.remove(); b.classList.remove('logo'); };
    b.classList.add('logo'); b.prepend(img);
  }
  return b;
}
