import { useEffect, useState } from 'preact/hooks';
import { STATS_URL } from './config.js';
import { baseballToday, fetchDay, applyDay } from './lib/mlb.js';
import { addDays } from './lib/scoring.js';

// The saved season file, topped up in the browser with today's live games.
// If the scheduled job falls behind, the app fills in up to a week by itself.
export function useStats(season) {
  const [state, setState] = useState({ stats: null, games: {}, error: null, live: false });
  useEffect(() => {
    if (!season) return;
    let dead = false, busy = false, timer, base = null, games = {}, loadedAt = 0;
    const show = (x) => !dead && setState((s) => ({ ...s, ...x }));

    async function tick() {
      if (busy || dead) return;
      clearTimeout(timer);
      if (document.hidden) return;
      busy = true;
      const wait = await load().catch(() => 60e3);
      busy = false;
      if (!dead) timer = setTimeout(tick, wait);
    }

    async function load() {
      try {
        if (!base || Date.now() - loadedAt > 30 * 60e3) {
          const r = await fetch(`${STATS_URL}/${season}.json`, { cache: 'no-cache' });
          if (!r.ok) throw new Error('missing');
          const fresh = await r.json();
          if (!base || fresh.updated >= base.updated) { base = fresh; games = {}; }
          loadedAt = Date.now();
          show({ stats: base, error: null });
        }
      } catch {
        if (!base) { show({ error: 'Stats didn’t load. We’ll keep trying.' }); return 20e3; }
      }
      const today = baseballToday();
      let live = false;
      if (today >= base.seasonStart && today <= addDays(base.seasonEnd, 6)) {
        let from = base.lastDay || base.seasonStart;
        if (from < addDays(today, -7)) from = addDays(today, -7);
        if (from > addDays(today, -1)) from = addDays(today, -1);
        if (from < base.seasonStart) from = base.seasonStart;
        try {
          let merged = base;
          for (let d = from; d <= today; d = addDays(d, 1)) {
            const done = games[d]?.games.every((g) => g.state === 'Final' || g.state === 'Off');
            if (!(done && d < today)) games[d] = await fetchDay(d);
            merged = applyDay(merged, games[d]);
          }
          live = games[today].games.some((g) => g.state === 'Live');
          show({ stats: { ...merged, updated: new Date().toISOString() }, games: { ...games }, live });
        } catch { /* live feed is a bonus; the saved file still shows */ }
      }
      return live ? 60e3 : 5 * 60e3;
    }
    const wake = () => { if (!document.hidden) tick(); };
    tick();
    document.addEventListener('visibilitychange', wake);
    return () => { dead = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); };
  }, [season]);
  return state;
}
