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

// One day's regular-season games, each on its official date.
async function gamesOn(day) {
  const d = await getJson(`${API}/schedule?sportId=1&date=${day}&hydrate=team,linescore`);
  const all = (d.dates || []).flatMap((x) => x.games || []).filter((g) => g.gameType === 'R');
  // A resumed game shows up again on the later date but belongs to its original one.
  const resumedFrom = [...new Set(all.map((g) => g.officialDate).filter((o) => o && o < day))];
  const seen = new Set();
  return { resumedFrom, mine: all.filter((g) => (g.officialDate || day) === day && !seen.has(g.gamePk) && seen.add(g.gamePk)) };
}
const isOff = (g) => /postponed|cancel/i.test(g.status?.detailedState || '');

// One day's games and every HR / HBP in them.
export async function fetchDay(day) {
  const { mine, resumedFrom } = await gamesOn(day);
  const events = {};
  const games = [];
  await Promise.all(mine.map(async (g) => {
    const state = g.status?.abstractGameState || 'Preview';
    const detail = g.status?.detailedState || '';
    const off = isOff(g);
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

// How each home run in a game was hit: [batter, feet, mph, pitch, pitcher, inning]. Feet and mph are null if not measured.
export function homersFromPlays(plays) {
  const out = [];
  for (const p of plays?.allPlays || []) {
    if (p.result?.eventType !== 'home_run') continue;
    const hit = [...(p.playEvents || [])].reverse().find((e) => e.hitData) || {};
    const feet = Math.round(hit.hitData?.totalDistance);
    out.push([p.matchup.batter.id, feet >= 200 ? feet : null, // the feed has the odd misread, like 17 feet
      Math.round(hit.hitData?.launchSpeed) || null,
      hit.details?.type?.description || '', p.matchup.pitcher?.fullName || '', p.about?.inning || null]);
  }
  return out;
}
const PLAY_FIELDS = 'allPlays,result,eventType,matchup,batter,pitcher,id,fullName,about,inning,playEvents,hitData,launchSpeed,totalDistance,details,type,description';
export async function fetchHomers(day) {
  const { mine, resumedFrom } = await gamesOn(day), homers = {};
  const played = mine.filter((g) => !isOff(g) && (g.status?.abstractGameState || 'Preview') !== 'Preview').sort((a, b) => (a.gameDate < b.gameDate ? -1 : 1));
  const lists = await Promise.all(played.map((g) => getJson(`${API}/game/${g.gamePk}/playByPlay?fields=${PLAY_FIELDS}`).then(homersFromPlays)));
  for (const [id, ...how] of lists.flat()) (homers[id] ||= []).push([day, ...how]);
  return { day, games: mine, homers, resumedFrom };
}
// Same rule as applyDay: a day with no games listed never erases anything.
export function applyHomers(detail, { day, games, homers }) {
  if (!games.length) return detail;
  const hr = {};
  for (const [id, list] of Object.entries(detail.hr)) { const rest = list.filter((h) => h[0] !== day); if (rest.length) hr[id] = rest; }
  for (const [id, list] of Object.entries(homers)) hr[id] = [...(hr[id] || []), ...list].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { ...detail, hr };
}

// Every hitter's season split four ways: { id: { h, a, vl, vr } }, each [plate appearances, at-bats, HR, HBP].
export async function fetchSplits(season) {
  const out = {};
  await Promise.all(['h', 'a', 'vl', 'vr'].map(async (code) => {
    const d = await getJson(`${API}/stats?stats=statSplits&group=hitting&season=${season}&sitCodes=${code}&playerPool=ALL&limit=10000&sportId=1&gameType=R`);
    for (const { player, stat = {} } of d.stats?.[0]?.splits || []) {
      const row = [stat.plateAppearances || 0, stat.atBats || 0, stat.homeRuns || 0, stat.hitByPitch || 0], had = out[player.id]?.[code];
      if (!had || had[0] < row[0]) (out[player.id] ||= {})[code] = row;
    }
  }));
  return out;
}
