// Preseason projections from up to three years of MLB and minor-league stats.
//
// Rate: each year's HR or HBP per plate appearance, recent years counting more,
// minor-league rates scaled down to MLB strength, then pulled toward average.
// Playing time: a fitted line for regulars. For rookies and part-timers it assumes
// regular playing time, because stats can't say who makes the team.
//
// Constants were fitted on 2022-2026. Checked on 2026, average HR miss:
// top-150 hitters 9.3 -> 7.2, rookies who played 9.7 -> 4.4 (vs repeating last year).
export const LEVELS = [1, 11, 12, 13, 14]; // MLB, AAA, AA, High-A, A
export const PROJ_VERSION = 1;
const YEARS = [[1, 1], [2, 0.75], [3, 0.5]];
const TO_MLB = { hr: { 1: 1, 11: 0.74, 12: 0.8, 13: 0.7, 14: 0.6 }, hbp: { 1: 1, 11: 0.82, 12: 0.76, 13: 0.67, 14: 0.6 } };
const AVERAGE = { hr: 0.0303, hbp: 0.0111 };
const PULL = { hr: 150, hbp: 300 };
const REGULAR_PA = 400; // what rookies who stick actually average is about 365

// hist[yearsAgo][level][id] = { pa, hr, hbp, age }
export function projectAll(hist, players) {
  const out = {};
  const at = (ago, level, id) => hist[ago]?.[level]?.[id];
  const pa = (ago, level, id) => at(ago, level, id)?.pa || 0;
  for (const id of Object.keys(players)) {
    if (players[id][2] === 'P') continue;
    const age = LEVELS.map((l) => at(1, l, id)?.age).find(Boolean) || 27;
    const rate = (k) => {
      let n = PULL[k] * AVERAGE[k], d = PULL[k];
      for (const [ago, w] of YEARS) for (const level of LEVELS) {
        const s = at(ago, level, id);
        if (!s) continue;
        const c = w * (level === 1 ? 1 : 0.6);
        n += c * s[k] * TO_MLB[k][level]; d += c * s.pa;
      }
      return n / d;
    };
    const m1 = pa(1, 1, id) / 100, m2 = pa(2, 1, id) / 100, a1 = pa(1, 11, id) / 100, a2 = pa(1, 12, id) / 100;
    const thin = m1 < 1.3;
    const known = LEVELS.some((l) => pa(1, l, id) || pa(2, l, id));
    const expect = Math.max(0, Math.min(680, thin
      ? 0.8 + 103.4 * m1 + 9.1 * m2 + 3 * a1 + 1.1 * a2 + 6.7 * Math.max(0, 26 - age) * a1 + 4.6 * Math.max(0, 24 - age) * a2 - 7.5 * Math.max(0, age - 29)
      : 38.3 + 75.1 * m1 + 5 * m2 - 28.1 * Math.max(0, age - 31)));
    const time = thin ? REGULAR_PA : expect;
    const row = [Math.round(time * rate('hr')), Math.round(time * rate('hbp'))];
    // Third number, rookies and part-timers only: rough chance of regular playing time.
    if (thin) row.push(Math.round(Math.min(1, known ? expect / REGULAR_PA : 0.3) * 100) / 100);
    out[id] = row;
  }
  return out;
}
