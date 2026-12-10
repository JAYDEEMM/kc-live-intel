// Kansas City-area teams for the shortcut buttons on both maps. Colors are each team's published primary and secondary.
// Matching is by event title, so it works for every source (MLB, ESPN, Ticketmaster, SeatGeek) without changing events.json.
export const TEAMS = [
  { id: 'chiefs', name: 'Chiefs', colors: ['#E31837', '#FFB81C'], match: /\bChiefs\b/ },
  { id: 'royals', name: 'Royals', colors: ['#004687', '#BD9B60'], match: /\bRoyals\b/ },
  { id: 'sporting', name: 'Sporting KC', colors: ['#91B0D5', '#002F65'], match: /\bSporting (KC|Kansas City)\b/ },
  { id: 'current', name: 'KC Current', colors: ['#62CBC9', '#CF3339'], match: /\b(KC|Kansas City) Current\b/ },
  // shortcut: ECHL colors from memory and no free source lists their games; the button appears once Ticketmaster data includes them.
  { id: 'mavericks', name: 'Mavericks', colors: ['#00539B', '#EF3E42'], match: /\b(KC|Kansas City) Mavericks\b/ },
  { id: 'jayhawks', name: 'KU Jayhawks', colors: ['#0051BA', '#E8000D'], match: /\bJayhawks\b/ },
  { id: 'roos', name: 'UMKC Roos', colors: ['#005596', '#FFC82E'], match: /\b(Kansas City Roos|UMKC)\b/ },
];

export const teamOf = (e) => (e.type === 'sports' && TEAMS.find((t) => t.match.test(e.title))) || null;

// Only teams with at least one event get a button.
export const teamsIn = (events) => TEAMS.filter((t) => events.some((e) => teamOf(e) === t));
