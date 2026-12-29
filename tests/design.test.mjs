// Keeps the design system honest. See "Design system" in README.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const root = css.slice(css.indexOf(':root {'), css.indexOf('}')), rest = css.replace(root, '');
const rules = (prop) => [...rest.matchAll(new RegExp(`(?<![-\\w])${prop}\\s*:\\s*([^;}]+)`, 'g'))].map((m) => m[1].trim());

test('spacing comes from the scale', () => {
  // 2px is the seam between the halves of a split bar.
  const bad = ['padding(?:-\\w+)*', 'margin(?:-\\w+)*', '(?:row-|column-)?gap'].flatMap(rules).filter((v) => /[\d.]+(px|rem|em)/.test(v.replace(/env\([^)]*\)/g, '')) && v !== '2px');
  assert.deepEqual(bad, []);
});
test('text uses the seven sizes, icons come from one set', () => {
  assert.deepEqual([...rules('font-size'), ...rules('font').filter((v) => v !== 'inherit')].filter((v) => !/var\(--t[1-7]\)/.test(v)), []);
  for (const f of ['src/ui.jsx', ...readdirSync('src/pages').map((x) => `src/pages/${x}`)]) assert.ok(!/[›‹→←↑↓↗✕×★☆−]|>\+</.test(readFileSync(f, 'utf8')), `typed symbol in ${f}`);
});
test('corners, colors and outlines come from tokens', () => {
  assert.deepEqual(rules('border-radius').filter((v) => /\dpx/.test(v)), []);
  assert.deepEqual(rest.match(/#[0-9a-f]{3,8}\b/gi) || [], []);
  assert.deepEqual(rules('border(?:-(?:top|bottom|left|right|block))?').filter((v) => !/^0$|^1px solid var\(--(line|edge|warn-line|pink-line)\)$|^2px solid var\(--red\)$/.test(v)), []);
});
test('controls are easy to see and hit', () => {
  const hex = (n) => root.match(new RegExp(`--${n}: (#[0-9a-f]+)`))[1].replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [.2126, .7152, .0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(hex(a)), lum(hex(b))].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  for (const on of ['card', 'bg']) assert.ok(ratio('edge', on) >= 3, `outline on ${on}`);
  for (const [t, on] of [['dim', 'bg'], ['dim', 'card'], ['dim', 'tint'], ['dim', 'paper'], ['dim', 'pink'], ['cream-dim', 'cream'], ['red', 'cream'], ['red', 'card'], ['navy', 'card'], ['card', 'navy'], ['card', 'red']]) assert.ok(ratio(t, on) >= 4.5, `${t} on ${on}`);
  assert.match(root, /--tap: 44px/);
});
test('one way to separate details, no inline spacing', () => {
  for (const f of ['src/ui.jsx', ...readdirSync('src/pages').map((x) => `src/pages/${x}`)]) { const s = readFileSync(f, 'utf8'); assert.ok(!s.includes(' · '), f); assert.ok(!/style=\{\{[^}]*(margin|padding|width|gap)/i.test(s), f); }
});
test('script is for titles only', () => {
  assert.deepEqual(rules('font').filter((v) => v.includes('--script')).length + rules('font-family').filter((v) => v.includes('--script')).length, 1);
  const f = readFileSync('src/ui.jsx', 'utf8').match(/export const lettering = (.*);/)[1], lettering = (0, eval)(f);
  assert.deepEqual(['Moonshots', 'Piñata Bombers', 'Señor Peña’s Long Balls', 'NYY FANS', 'ОЧКИ', 'Bombs 💣', 'LA Dingers'].map(lettering), ['', '', 'long', 'plain', 'plain', '', '']);
});
