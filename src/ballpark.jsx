// The ballpark at the foot of most pages. Drawn from real field measurements in feet, seen from behind home plate.
// The middle 390 fills a phone. Wider screens show more of the outfield.
const W = 390, BACK = 60; // feet the viewer stands behind the plate
const at = (x, y) => [W / 2 + 290 * x / (y + BACK), 6 + 12600 / (y + BACK)].map((v) => v.toFixed(1)).join(' ');
const shape = (pts) => `M${pts.map((p) => at(...p)).join('L')}Z`;
const arc = (y, r, from = 0, to = 360, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const t = (from + (to - from) * i / n) * Math.PI / 180; return [r * Math.cos(t), y + r * Math.sin(t)]; });
const ring = (r, wide) => shape([...arc(0, r, 8, 172), ...arc(0, r - wide, 8, 172).reverse()]);
const up = (px) => arc(0, 395, 8, 172).map((p) => { const [x, y] = at(...p).split(' '); return `${x} ${(y - px).toFixed(1)}`; });
const above = (px) => `M${up(0).join('L')}L${up(px).reverse().join('L')}Z`;

const SIDE = 63.64; // first and third base, measured across and out
const base = (x, y, r) => shape([[x, y - r], [x + r, y], [x, y + r], [x - r, y]]);
const box = (x) => shape([[x - 2, -3], [x + 2, -3], [x + 2, 4], [x - 2, 4]]);
const plate = shape([[-1.6, 1.6], [1.6, 1.6], [1.6, 0], [0, -1.8], [-1.6, 0]]);

const PARK = {
  stands: above(50), seats: [22, 31, 40].map((n) => `M${up(n).join('L')}`).join(''), wall: above(13),
  outfield: shape([...arc(0, 395, 8, 172), [-400, -20], [400, -20]]), mowed: Array.from({ length: 9 }, (_, i) => ring(145 + i * 30, 15)).join(''), track: ring(395, 23),
  dirt: shape([[0, -4], ...arc(60.5, 95, -14, 194)]), infield: shape([[0, 14], [SIDE - 11, SIDE], [0, 2 * SIDE - 11], [11 - SIDE, SIDE]]), circles: shape(arc(2, 13)) + shape(arc(60.5, 9)),
  lines: `M${at(280, 280)}L${at(0, 0)}L${at(-280, 280)}`, boxes: box(4.6) + box(-4.6), bases: base(SIDE, SIDE, 2.6) + base(-SIDE, SIDE, 2.6) + base(0, 2 * SIDE, 3.4) + plate,
};
const Lights = ({ x }) => <><path d={`M${x} 22V-34`} stroke="var(--navy)" stroke-width="2.5" /><rect x={x - 13} y="-44" width="26" height="14" rx="2" fill="var(--navy)" />
  {[-8, 0, 8].map((n) => <g key={n} fill="var(--warn)"><circle cx={x + n} cy="-40" r="2" /><circle cx={x + n} cy="-34" r="2" /></g>)}</>;

export const Ballpark = () => <div class="ballpark" aria-hidden="true"><svg viewBox="-400 -46 1190 300" preserveAspectRatio="xMidYMax slice">
  <path d={PARK.stands} fill="var(--stands)" /><path d={PARK.seats} fill="none" stroke="var(--fill)" stroke-width="1.5" stroke-dasharray="1.5 5" />
  <Lights x={46} /><Lights x={344} />
  <path d={PARK.outfield} fill="var(--grass)" /><path d={PARK.mowed} fill="var(--mowed)" /><path d={PARK.track} fill="var(--clay)" /><path d={PARK.wall} fill="var(--navy)" />
  <path d={PARK.dirt} fill="var(--clay)" /><path d={PARK.infield} fill="var(--grass)" /><path d={PARK.circles} fill="var(--clay)" />
  <g fill="none" stroke="var(--card)"><path d={PARK.lines} stroke-width="2.2" /><path d={PARK.boxes} stroke-width="1.5" /></g><path d={PARK.bases} fill="var(--card)" />
</svg></div>;
