// Pace, streaks, splits, draft value and distances. Like scoring, all of it is worked out from dated events.
import { daysBetween, ptsFor } from './scoring.js';

const col = (type) => (type === 'hr' ? 1 : 2);
const lastDayOf = (stats, today) => (today < stats.seasonEnd ? today : stats.seasonEnd);

// How a player is going. `pace` is a full-season total at the current rate, or null when it's too early to say or it's over.
export function form(events, type, stats, today) {
  const end = lastDayOf(stats, today), i = col(type);
  const days = (events || []).filter((e) => e[i] > 0).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const total = days.reduce((n, e) => n + e[i], 0);
  const gone = daysBetween(stats.seasonStart, end) + 1, length = daysBetween(stats.seasonStart, stats.seasonEnd) + 1;
  const over = today > stats.seasonEnd;
  let wait = 0;
  for (let k = 1; k < days.length; k++) wait = Math.max(wait, daysBetween(days[k - 1][0], days[k][0]));
  const since = days.length ? daysBetween(days.at(-1)[0], end) : null;
  return { total, over, pace: over || gone < 14 ? null : Math.round((total * length) / gone), since, last: days.at(-1)?.[0] || null, wait: Math.max(wait, since || 0), multi: days.filter((e) => e[i] > 1).length };
}

// Home/away and lefty/righty. A home run rate uses at-bats; a hit-by-pitch isn't an at-bat, so its rate uses plate appearances.
export function splits(row, type) {
  if (!row) return null;
  const pick = (code) => { const [pa, ab, hr, hbp] = row[code] || [0, 0, 0, 0], n = type === 'hr' ? hr : hbp, tries = type === 'hr' ? ab : pa; return { n, tries, every: n ? Math.round((tries / n) * 10) / 10 : null }; };
  const [h, a, vl, vr] = ['h', 'a', 'vl', 'vr'].map(pick), n = h.n + a.n, tries = h.tries + a.tries;
  return { h, a, vl, vr, n, every: n ? Math.round((tries / n) * 10) / 10 : null };
}

// Draft value: the best season so far "should" go to the first pick, the second best to the second, and so on.
// `diff` is how many points a pick has over or under that. HR and HBP picks are judged separately.
// Only clear misses and clear wins are called busts and steals: at least 2 off, and a fifth of what the pick should bring.
export const VALUE_AFTER = 20;
export function draftValue(spots, stats, settings, today) {
  if (!stats?.lastDay || daysBetween(stats.seasonStart, today) < VALUE_AFTER) return [];
  return ['hr', 'hbp'].flatMap((type) => {
    const picks = spots.filter((s) => s.type === type && s.pickNo != null).sort((a, b) => a.pickNo - b.pickNo).map((spot) => {
      let n = 0;
      for (const e of stats.events[spot.playerId] || []) if (!settings.startDate || e[0] >= settings.startDate) n += e[col(type)];
      return { spot, type, n };
    });
    const best = picks.map((p) => p.n).sort((a, b) => b - a);
    return picks.map((p, k) => ({ ...p, pick: p.spot.pickNo + 1, par: best[k], call: Math.abs(p.n - best[k]) < Math.max(2, best[k] / 5) ? 'fair' : p.n > best[k] ? 'steal' : 'bust', diff: Math.round((p.n - best[k]) * ptsFor(type, settings) * 100) / 100 }));
  }).sort((a, b) => b.diff - a.diff || b.pick - a.pick);
}

// Longest home runs, farthest first. With `spots`, only ones that counted for a team.
export function longest(detail, settings, spots, limit = 50) {
  const rows = [];
  const add = (id, spot, keep) => { for (const h of detail?.hr?.[id] || []) if (h[1] && keep(h[0])) rows.push({ id: Number(id), spot, day: h[0], feet: h[1], mph: h[2], pitch: h[3], pitcher: h[4], inning: h[5] }); };
  if (spots) for (const s of spots) { if (s.type === 'hr') add(s.playerId, s, (d) => (!settings.startDate || d >= settings.startDate) && (!s.addedOn || d >= s.addedOn) && (!s.droppedOn || d < s.droppedOn)); }
  else for (const id of Object.keys(detail?.hr || {})) add(id, null, () => true);
  return rows.sort((a, b) => b.feet - a.feet || (b.mph || 0) - (a.mph || 0) || (a.day < b.day ? -1 : 1)).slice(0, limit);
}
