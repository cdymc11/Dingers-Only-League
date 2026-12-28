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

export function standings(teams, spots, stats, settings, range) {
  const rows = rank(teams.map((team) => ({ team, ...teamTotal(team, spots, stats, settings, range) })));
  const lastRank = rows.length ? rows[rows.length - 1].rank : 0;
  const started = rows.some((r) => r.points !== 0);
  return rows.map((r) => ({
    ...r,
    status: !started || lastRank === 1 ? null
      : r.rank === 1 ? 'win'
      : settings.loseLast && r.rank === lastRank ? 'lose'
      : settings.loseSecond && r.rank === 2 ? 'lose' : null,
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
