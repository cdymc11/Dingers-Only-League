// Builds <dir>/<season>.json: every HR and HBP of the season, by date.
// Then <dir>/<season>-detail.json: how each HR was hit, and home/away and lefty/righty splits.
// Usage: node scripts/update-stats.mjs <dir> [season ...]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { baseballToday, fetchDay, fetchPlayers, fetchSeason, fetchTotals, applyDay, applyHomers, fetchHomers, fetchSplits } from '../src/lib/mlb.js';
import { addDays } from '../src/lib/scoring.js';
import { LEVELS, PROJ_VERSION, projectAll } from '../src/lib/projections.js';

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

async function addProjections(stats, season) {
  const hist = {};
  await pool([1, 2, 3].flatMap((ago) => LEVELS.map((level) => [ago, level])), 5, async ([ago, level]) => {
    (hist[ago] ||= {})[level] = await fetchTotals(season - ago, level);
  });
  stats.prior = Object.fromEntries(Object.entries(hist[1][1]).filter(([, s]) => s.hr || s.hbp).map(([id, s]) => [id, [s.hr, s.hbp]]));
  stats.proj = projectAll(hist, stats.players);
  stats.projVersion = PROJ_VERSION;
}

// Extras for the player card. Kept in their own file, so a problem here can never touch the scores.
async function addDetail(season, dates) {
  const file = `${dir}/${season}-detail.json`, end = [today, addDays(dates.seasonEnd, 6)].sort()[0];
  if (today < dates.seasonStart) return;
  let detail = await readFile(file, 'utf8').then(JSON.parse, () => ({ season, hr: {}, splits: {}, lastDay: null }));
  if (detail.lastDay && detail.lastDay > addDays(dates.seasonEnd, 5)) return;
  const from = [detail.lastDay ? addDays(detail.lastDay, -4) : dates.seasonStart, dates.seasonStart].sort()[1];
  const days = new Set(), again = new Set();
  for (let d = from; d <= end; d = addDays(d, 1)) days.add(d);
  const run = (list) => pool(list, 3, async (day) => {
    const r = await fetchHomers(day);
    r.resumedFrom.forEach((d) => !days.has(d) && d >= dates.seasonStart && again.add(d));
    detail = applyHomers(detail, r);
  });
  await run(days);
  await run([...again]);
  const splits = await fetchSplits(season);
  if (Object.keys(splits).length) detail.splits = splits;
  Object.assign(detail, { lastDay: end, updated: new Date().toISOString() });
  await writeFile(file, JSON.stringify(detail));
  console.log(`${season}: details for ${Object.values(detail.hr).flat().length} HR, splits for ${Object.keys(detail.splits).length} hitters`);
}

const seasonDates = {};
for (const season of seasons) {
  const file = `${dir}/${season}.json`;
  let stats = await readFile(file, 'utf8').then(JSON.parse, () => ({ season, events: {}, lastDay: null }));
  const dates = seasonDates[season] = await fetchSeason(season);
  if (stats.lastDay && stats.lastDay > addDays(dates.seasonEnd, 5)) {
    if (stats.projVersion !== PROJ_VERSION) { await addProjections(stats, season); await writeFile(file, JSON.stringify(stats)); }
    console.log(`${season}: finished, ${Object.keys(stats.proj).length} projections`);
    continue;
  }
  Object.assign(stats, dates);

  let players = await fetchPlayers(season).catch(() => ({}));
  // Free agents drop off the new season's list, but people still want to draft them.
  const listed = Object.keys(players).length >= 300;
  const before = await fetchPlayers(season - 1).catch(() => ({}));
  for (const [id, [name, team, pos]] of Object.entries(before)) players[id] ||= [name, listed ? 'FA' : team, pos];
  stats.players = { ...stats.players, ...players };
  await addProjections(stats, season);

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

for (const season of seasons) await addDetail(season, seasonDates[season]).catch((e) => console.log(`${season}: details skipped, ${e.message}`));
