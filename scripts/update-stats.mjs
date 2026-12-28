// Builds <dir>/<season>.json: every HR and HBP of the season, by date.
// Usage: node scripts/update-stats.mjs <dir> [season ...]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { baseballToday, fetchDay, fetchPlayers, fetchSeason, fetchSeasonTotals, applyDay } from '../src/lib/mlb.js';
import { addDays } from '../src/lib/scoring.js';

const [dir = 'stats-out', ...asked] = process.argv.slice(2);
const today = baseballToday();
const year = Number(today.slice(0, 4));
const winter = today.slice(5) >= '11-01';
const seasons = asked.length ? asked.map(Number) : winter ? [year, year + 1] : [year];
await mkdir(dir, { recursive: true });

async function pool(items, n, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (queue.length) await fn(queue.shift()); }));
}

for (const season of seasons) {
  const file = `${dir}/${season}.json`;
  let stats = await readFile(file, 'utf8').then(JSON.parse, () => ({ season, events: {}, lastDay: null }));
  const dates = await fetchSeason(season);
  if (stats.lastDay && stats.lastDay > addDays(dates.seasonEnd, 5)) { console.log(`${season}: finished, nothing to do`); continue; }
  Object.assign(stats, dates);

  let players = await fetchPlayers(season).catch(() => ({}));
  // Free agents drop off the new season's list, but people still want to draft them.
  const listed = Object.keys(players).length >= 300;
  const before = await fetchPlayers(season - 1).catch(() => ({}));
  for (const [id, [name, team, pos]] of Object.entries(before)) players[id] ||= [name, listed ? 'FA' : team, pos];
  stats.players = { ...stats.players, ...players };
  stats.prior = await fetchSeasonTotals(season - 1);

  // Re-read the last few days every time, because MLB corrects box scores.
  const end = [today, addDays(dates.seasonEnd, 6)].sort()[0];
  let from = stats.lastDay ? addDays(stats.lastDay, -4) : dates.seasonStart;
  if (from < dates.seasonStart) from = dates.seasonStart;
  const days = new Set();
  for (let d = from; d <= end; d = addDays(d, 1)) days.add(d);

  const again = new Set();
  const run = (list) => pool(list, 4, async (day) => {
    const r = await fetchDay(day);
    r.resumedFrom.forEach((d) => !days.has(d) && d >= dates.seasonStart && again.add(d));
    stats = applyDay(stats, r);
  });
  await run(days);
  await run([...again]);

  if (days.size) stats.lastDay = end;
  stats.updated = new Date().toISOString();
  await writeFile(file, JSON.stringify(stats));
  const sum = (i) => Object.values(stats.events).flat().reduce((s, e) => s + e[i], 0);
  console.log(`${season}: ${days.size} days read, ${sum(1)} HR, ${sum(2)} HBP, ${Object.keys(stats.players).length} players, through ${stats.lastDay}`);
}
