// Reads the MLB stats feed. Shared by the scheduled job (Node) and the app (live games).
const API = 'https://statsapi.mlb.com/api/v1';

async function getJson(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} from ${url}`);
      return await r.json();
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((ok) => setTimeout(ok, 700 * (i + 1)));
    }
  }
}

// The baseball "day" rolls over at 6am Eastern, so late West Coast games stay on their date.
export function baseballToday(now = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(now - 6 * 3600e3));
}

export function eventsFromBox(box) {
  const out = [];
  for (const side of ['away', 'home']) {
    for (const p of Object.values(box?.teams?.[side]?.players || {})) {
      const b = p.stats?.batting || {};
      const hr = b.homeRuns || 0, hbp = b.hitByPitch || 0;
      if (hr || hbp) out.push([p.person.id, hr, hbp]);
    }
  }
  return out;
}

// One day's games and every HR / HBP in them.
export async function fetchDay(day) {
  const d = await getJson(`${API}/schedule?sportId=1&date=${day}&hydrate=team,linescore`);
  const all = (d.dates || []).flatMap((x) => x.games || []).filter((g) => g.gameType === 'R');
  // A resumed game shows up again on the later date but belongs to its original one.
  const resumedFrom = [...new Set(all.map((g) => g.officialDate).filter((o) => o && o < day))];
  const seen = new Set();
  const mine = all.filter((g) => (g.officialDate || day) === day && !seen.has(g.gamePk) && seen.add(g.gamePk));
  const events = {};
  const games = [];
  await Promise.all(mine.map(async (g) => {
    const state = g.status?.abstractGameState || 'Preview';
    const detail = g.status?.detailedState || '';
    const off = /postponed|cancel/i.test(detail);
    const row = {
      id: g.gamePk, state: off ? 'Off' : state, detail, start: g.gameDate,
      inning: state === 'Live' && g.linescore?.currentInning ? `${(g.linescore.inningState || '').slice(0, 3)} ${g.linescore.currentInning}` : '',
      away: { abbr: g.teams.away.team.abbreviation || g.teams.away.team.name, runs: g.teams.away.score ?? null },
      home: { abbr: g.teams.home.team.abbreviation || g.teams.home.team.name, runs: g.teams.home.score ?? null },
      hits: [],
    };
    games.push(row);
    if (off || state === 'Preview') return;
    row.hits = eventsFromBox(await getJson(`${API}/game/${g.gamePk}/boxscore`));
    for (const [id, hr, hbp] of row.hits) {
      const e = (events[id] ||= [0, 0]);
      e[0] += hr; e[1] += hbp;
    }
  }));
  games.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.id - b.id));
  return { day, games, events, resumedFrom };
}

// Add a fetched day. If the feed lists no games at all, keep what we already have:
// a hiccup in the feed must never erase points.
export const applyDay = (stats, r) => (r.games.length ? mergeDay(stats, r.day, r.events) : stats);

// Replace everything known about one day (so corrections and re-runs are safe).
export function mergeDay(stats, day, events) {
  const next = {};
  for (const [id, list] of Object.entries(stats.events || {})) {
    const rest = list.filter((e) => e[0] !== day);
    if (rest.length) next[id] = rest;
  }
  for (const [id, [hr, hbp]] of Object.entries(events)) {
    next[id] = [...(next[id] || []), [day, hr, hbp]].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }
  return { ...stats, events: next };
}

export async function fetchSeason(season) {
  const d = await getJson(`${API}/seasons/${season}?sportId=1`);
  const s = d.seasons?.[0] || {};
  return { seasonStart: s.regularSeasonStartDate || `${season}-03-25`, seasonEnd: s.regularSeasonEndDate || `${season}-09-27` };
}

export async function fetchPlayers(season) {
  const [t, p] = await Promise.all([
    getJson(`${API}/teams?sportId=1&season=${season}`),
    getJson(`${API}/sports/1/players?season=${season}`),
  ]);
  const abbr = Object.fromEntries((t.teams || []).map((x) => [x.id, x.abbreviation]));
  const out = {};
  for (const x of p.people || []) out[x.id] = [x.fullName, abbr[x.currentTeam?.id] || '', x.primaryPosition?.abbreviation || ''];
  return out;
}

// Season batting totals at one level (sportId 1 is MLB, 11-14 are AAA down to A).
export async function fetchTotals(season, sportId = 1) {
  const d = await getJson(`${API}/stats?stats=season&group=hitting&season=${season}&sportId=${sportId}&playerPool=ALL&limit=10000`);
  const out = {};
  for (const { player, stat = {} } of d.stats?.[0]?.splits || []) {
    const row = { pa: stat.plateAppearances || 0, hr: stat.homeRuns || 0, hbp: stat.hitByPitch || 0, age: stat.age };
    if (!out[player.id] || out[player.id].pa < row.pa) out[player.id] = row;
  }
  return out;
}
