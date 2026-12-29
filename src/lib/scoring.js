// Pure scoring. Nothing here is stored: every total is worked out from dated
// events, so a dropped player simply stops at the drop date.
//
// stats.events[playerId] = [[ 'YYYY-MM-DD', hr, hbp ], ...]
// spot = { playerId, name, teamId, type:'hr'|'hbp', addedOn, droppedOn }
// A player counts from addedOn (inclusive) until droppedOn (exclusive).

export const DEFAULT_SETTINGS = {
  hrPts: 1, hbpPts: 1, hrSlots: 7, hbpSlots: 1,
  maxMoves: 1, moveDeadline: null, startDate: null,
  loseSecond: true, loseLast: true,
};

export const DEFAULT_RULES = `Every home run by one of your HR players and every hit-by-pitch on your HBP player scores for your team.

1st place wins. 2nd place and last place both lose, and each picks one: a 9-9-9 Challenge or a 10k run.

A dropped player's points stay with your team. A new player starts from zero on the day of the move.`;

export function countBetween(stats, playerId, from, until, through) {
  let hr = 0, hbp = 0;
  for (const [day, h, b] of stats?.events?.[playerId] || []) {
    if (from && day < from) continue;
    if (until && day >= until) continue;
    if (through && day > through) continue;
    hr += h; hbp += b;
  }
  return { hr, hbp };
}

// A player can be on many teams in a season, but never on two for the same day. Finds a stint that shares a day
// with a new one that starts on `from` (null means the start of the season) and hasn't ended. The latest one if there are several.
export const clash = (spots, playerId, from) => spots
  .filter((s) => s.playerId === playerId && (!s.droppedOn || ((!from || from < s.droppedOn) && !(s.addedOn >= s.droppedOn))))
  .sort((a, b) => ((a.droppedOn || '9') < (b.droppedOn || '9') ? 1 : -1))[0] || null;

const later = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

export function spotCount(spot, stats, settings, { since, through } = {}) {
  const from = later(later(spot.addedOn, settings.startDate), since);
  return countBetween(stats, spot.playerId, from, spot.droppedOn, through)[spot.type];
}

export const ptsFor = (type, settings) => Number(type === 'hr' ? settings.hrPts : settings.hbpPts) || 0;

const tidy = (n) => Math.round(n * 100) / 100;

export function spotPoints(spot, stats, settings, range) {
  return tidy(spotCount(spot, stats, settings, range) * ptsFor(spot.type, settings));
}

export function teamTotal(team, spots, stats, settings, range) {
  let hr = 0, hbp = 0;
  for (const s of spots) {
    if (s.teamId !== team.id) continue;
    const n = spotCount(s, stats, settings, range);
    if (s.type === 'hr') hr += n; else hbp += n;
  }
  const adj = range?.since ? 0 : Number(team.adjustment) || 0;
  return { hr, hbp, adj, points: tidy(hr * ptsFor('hr', settings) + hbp * ptsFor('hbp', settings) + adj) };
}

// Ties share a rank: 1, 2, 2, 4.
export function rank(rows, key = 'points') {
  const sorted = [...rows].sort((a, b) => b[key] - a[key] || a.team.name.localeCompare(b.team.name));
  let r = 0;
  return sorted.map((row, i) => {
    if (i === 0 || row[key] !== sorted[i - 1][key]) r = i + 1;
    return { ...row, rank: r };
  });
}

// Roster order: drafted players by pick, then everyone added since, oldest first. A dropped
// player keeps his place, so the newest player is always last in his section.
export function rosterOrder(spots, moves) {
  const joined = (s) => s.at || moves.filter((m) => m.in.id === s.playerId && m.teamId === s.teamId && m.date === s.addedOn)
    .reduce((t, m) => Math.max(t, m.createdAt), 0);
  const keyed = spots.map((s) => ({ s, pick: s.pickNo ?? Infinity, at: joined(s) }));
  return keyed.sort((a, b) => (a.pick === b.pick ? a.at - b.at || a.s.name.localeCompare(b.s.name) : a.pick - b.pick)).map((x) => x.s);
}

export const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

// Which places lose, as numbers. Last place is separate (loseLast) so it still means
// last if teams are added or removed. Leagues saved before this only had loseSecond.
export const losingPlaces = (settings) => settings.losePlaces ?? (settings.loseSecond === false ? [] : [2]);
export const losingText = (settings, teamCount) => {
  const l = losingPlaces(settings).filter((n) => n < teamCount).sort((a, b) => a - b).map(ordinal);
  if (settings.loseLast) l.push('last');
  return l.length > 2 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l.join(' and ') || 'None';
};

export function standings(teams, spots, stats, settings, range) {
  const rows = rank(teams.map((team) => ({ team, ...teamTotal(team, spots, stats, settings, range) })));
  const lastRank = rows.length ? rows[rows.length - 1].rank : 0;
  const started = rows.some((r) => r.points !== 0);
  // Teams that tie share every place they cover: a two-way tie for 2nd is both 2nd and 3rd.
  const places = losingPlaces(settings).filter((n) => n < rows.length);
  const loses = (r) => {
    const end = r.rank + rows.filter((x) => x.rank === r.rank).length - 1;
    return (settings.loseLast && r.rank === lastRank) || places.some((n) => (r.rank === 1 ? n === 1 : n >= r.rank && n <= end));
  };
  return rows.map((r) => ({
    ...r,
    status: !started || lastRank === 1 ? null
      : loses(r) ? 'lose'
      : r.rank === 1 ? 'win' : null,
  }));
}

export function addDays(day, n) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function history(teams, spots, stats, settings, from, to) {
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const at = new Map(days.map((d, i) => [d, i]));
  const series = teams.map((team) => {
    const gain = new Array(days.length).fill(0);
    for (const s of spots) {
      if (s.teamId !== team.id) continue;
      const start = later(s.addedOn, settings.startDate);
      for (const [day, h, b] of stats?.events?.[s.playerId] || []) {
        if (start && day < start) continue;
        if (s.droppedOn && day >= s.droppedOn) continue;
        const i = at.get(day);
        if (i !== undefined) gain[i] += (s.type === 'hr' ? h : b) * ptsFor(s.type, settings);
      }
    }
    let sum = Number(team.adjustment) || 0;
    return { team, values: gain.map((g) => tidy((sum += g))) };
  });
  return { days, series };
}

// Season-end projection: what a player has already scored for the team, plus the
// rest of the season at a blend of the preseason projection and this year's pace.
// The 1.6 multiplier and 0.9 cap come from the original Dingers Only site.
export function projectSpot(spot, stats, settings, today) {
  const soFar = spotCount(spot, stats, settings);
  if (spot.droppedOn) return soFar;
  const total = daysBetween(stats.seasonStart, stats.seasonEnd) + 1;
  const gone = Math.min(total, Math.max(0, daysBetween(stats.seasonStart, today) + 1));
  const f = gone / total;
  const i = spot.type === 'hr' ? 0 : 1;
  const prior = stats.proj?.[spot.playerId]?.[i] ?? stats.prior?.[spot.playerId]?.[i] ?? 0;
  const season = countBetween(stats, spot.playerId)[spot.type];
  const w = Math.min(0.9, f * 1.6);
  const full = f > 0 ? w * (season / f) + (1 - w) * prior : prior;
  return soFar + full * (1 - f);
}

export function projected(teams, spots, stats, settings, today) {
  return rank(teams.map((team) => {
    let points = Number(team.adjustment) || 0;
    for (const s of spots) if (s.teamId === team.id) points += projectSpot(s, stats, settings, today) * ptsFor(s.type, settings);
    return { team, points: Math.round(points) };
  }));
}

// Snake or straight order: one team id per pick.
export function buildOrder(teamIds, rounds, format = 'snake') {
  const out = [];
  for (let r = 0; r < rounds; r++) out.push(...(format === 'snake' && r % 2 ? [...teamIds].reverse() : teamIds));
  return out;
}

// The 30 days ending today, or ending with the season once it's over.
export function last30(stats, today) {
  const through = stats && today > stats.seasonEnd ? stats.seasonEnd : today;
  return { since: addDays(through, -29), through };
}

// Every day a rostered player scored for his team, newest first. `total` is his season count through that day.
export function latest(spots, stats, settings, limit = Infinity) {
  const out = [];
  for (const spot of spots) {
    const from = later(spot.addedOn, settings.startDate);
    let total = 0;
    for (const [day, hr, hbp] of [...(stats?.events?.[spot.playerId] || [])].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const n = spot.type === 'hr' ? hr : hbp;
      total += n;
      if (!n || (from && day < from) || (spot.droppedOn && day >= spot.droppedOn)) continue;
      out.push({ spot, day, n, total, points: tidy(n * ptsFor(spot.type, settings)) });
    }
  }
  return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.points - a.points || b.total - a.total)).slice(0, limit);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Turn [[day, count]] into bars for each month so far. March is only a few days, so it joins April.
export function byMonth(days, stats, today) {
  const end = (today < stats.seasonEnd ? today : stats.seasonEnd).slice(0, 7), out = [];
  for (let m = stats.seasonStart.slice(0, 7); m <= end; m = addDays(m + '-28', 5).slice(0, 7)) out.push({ keys: [m], label: MONTHS[m.slice(5) - 1], n: 0 });
  if (out[0]?.label === 'Mar' && out[1]) out.splice(0, 2, { keys: [...out[0].keys, ...out[1].keys], label: 'Mar/Apr', n: 0 });
  for (const [day, n] of days) { const b = out.find((x) => x.keys.includes(day.slice(0, 7))); if (b) b.n = tidy(b.n + n); }
  return out.map(({ label, n }) => ({ label, n }));
}
