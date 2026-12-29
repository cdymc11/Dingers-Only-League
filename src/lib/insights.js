// Pace, streaks, splits and distances. Like scoring, all of it is worked out from dated events.
import { byMonth, daysBetween } from './scoring.js';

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
  return { h, a, vl, vr, n, tries, every: n ? Math.round((tries / n) * 10) / 10 : null };
}

// Longest home runs, farthest first. With `spots`, only ones that counted for a team.
export function longest(detail, settings, spots, limit = 50) {
  const rows = [];
  const add = (id, spot, keep) => { for (const h of detail?.hr?.[id] || []) if (h[1] && keep(h[0])) rows.push({ id: Number(id), spot, day: h[0], feet: h[1], mph: h[2], pitch: h[3], pitcher: h[4], inning: h[5] }); };
  if (spots) for (const s of spots) { if (s.type === 'hr') add(s.playerId, s, (d) => (!settings.startDate || d >= settings.startDate) && (!s.addedOn || d >= s.addedOn) && (!s.droppedOn || d < s.droppedOn)); }
  else for (const id of Object.keys(detail?.hr || {})) add(id, null, () => true);
  return rows.sort((a, b) => b.feet - a.feet || (b.mph || 0) - (a.mph || 0) || (a.day < b.day ? -1 : 1)).slice(0, limit);
}

// Ways to sort the player list, using the same numbers as the player card.
// `head` is the column heading. `low` means fewer is better. `detail` means it needs the separate detail file.
export function sorts(type, stats, today) {
  const T = type.toUpperCase(), year = stats.season;
  return [
    { key: 'month', name: 'Last 30 days', head: '30 days', group: 'This season' },
    form([], type, stats, today).pace !== null && { key: 'pace', name: 'On pace for', head: 'Pace', group: 'This season' },
    { key: 'every', name: type === 'hr' ? 'At-bats per HR' : 'Trips per HBP', head: type === 'hr' ? 'AB per HR' : 'Per HBP', group: 'This season', low: true, detail: true },
    { key: 'last', name: `Most recent ${T}`, head: `Last ${T}`, group: 'This season' },
    { key: 'multi', name: 'Two or more in a day', head: '2+ days', group: 'This season' },
    type === 'hr' && { key: 'far', name: 'Longest HR', head: 'Feet', group: 'This season', detail: true },
    { key: 'h', name: 'At home', head: 'Home', group: 'Where they come from', detail: true },
    { key: 'a', name: 'Away', head: 'Away', group: 'Where they come from', detail: true },
    { key: 'vl', name: 'Off lefties', head: 'Lefties', group: 'Where they come from', detail: true },
    { key: 'vr', name: 'Off righties', head: 'Righties', group: 'Where they come from', detail: true },
    // The same months as the chart on the player card, up to the current one.
    ...(today < stats.seasonStart ? [] : byMonth([], stats, today)).map(({ label }) => ({ key: label, name: label, head: label, group: 'By month' })),
    { key: 'proj', name: 'Preseason projection', head: 'Proj', group: 'Before this season' },
    { key: 'prior', name: 'Last season', head: `${year - 1}`, group: 'Before this season' },
  ].filter(Boolean);
}

// One player's number for a sort, or null when there isn't one. `last` is a date.
export function sortValue(key, id, type, stats, detail, today) {
  const i = type === 'hr' ? 0 : 1, events = stats.events[id];
  if (key === 'proj' || key === 'prior') return stats[key]?.[id]?.[i] ?? null;
  if (key === 'far') return Math.max(0, ...(detail?.hr?.[id] || []).map((h) => h[1] || 0)) || null;
  if (key === 'pace' || key === 'last' || key === 'multi') return form(events, type, stats, today)[key];
  const month = byMonth((events || []).map((e) => [e[0], e[i + 1]]), stats, today).find((m) => m.label === key);
  if (month) return month.n;
  const cut = splits(detail?.splits?.[id], type);
  return key === 'every' ? cut?.every ?? null : cut?.[key]?.n ?? null;
}

// Someone who homers in his only at-bat shouldn't lead the majors, so rates need about one try for each day of the season.
export const enoughTries = (stats, today) => Math.max(1, daysBetween(stats.seasonStart, lastDayOf(stats, today)) + 1);
