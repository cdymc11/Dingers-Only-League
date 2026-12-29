import { Face } from './ui.jsx';
import { places, placeName, placeOf, roomFor } from './lib/lineup.js';

// Where each spot stands, in percent of the picture. Outfielders stand where they play in MLB if it’s free.
const STAND = { LF: [17, 19], CF: [50, 11], RF: [83, 19], SS: [33, 41], '2B': [67, 41], '3B': [17, 62], '1B': [83, 62], DH: [17, 88], C: [50, 88], hbp: [83, 88] };
// The picture only works with one player in each place.
export const canStand = (settings, spots) => !!settings.lineup && places(settings).every((p) => Math.max(roomFor(settings, p), spots.filter((s) => placeOf(s) === p && !s.droppedOn).length) <= (p === 'OF' ? 3 : 1));

export function Field({ settings, spots, stats, onOpen }) {
  const at = places(settings).flatMap((p) => { const here = spots.filter((s) => placeOf(s) === p && !s.droppedOn);
    if (p !== 'OF') return [[p, p, here[0]]];
    const grass = { LF: null, CF: null, RF: null }, rest = here.filter((s) => { const pos = stats?.players[s.playerId]?.[2]; if (!(pos in grass) || grass[pos]) return true; grass[pos] = s; return false; });
    for (const k of Object.keys(grass)) grass[k] ||= rest.shift();
    let open = roomFor(settings, p) - here.length;
    return Object.entries(grass).filter(([, s]) => s || open-- > 0).map(([k, s]) => [k, p, s]); });
  return <div class="field-view"><svg viewBox="0 0 358 470" preserveAspectRatio="none" aria-hidden="true">
    <rect width="358" height="470" fill="var(--mowed)" /><path d="M0 0h358v40Q179-32 0 40Z" fill="var(--navy)" />
    <path d="M179 436L20 272Q179 98 338 272Z" fill="var(--clay)" /><path d="M179 384L84 286 179 192 274 286Z" fill="var(--grass)" />
    <circle cx="179" cy="288" r="17" fill="var(--clay)" /><circle cx="179" cy="420" r="40" fill="var(--clay)" /><path d="M179 426L-40 196M179 426L398 196" stroke="var(--card)" stroke-width="2" /></svg>
    {at.map(([k, p, s]) => <div key={k} class="stand" style={{ left: `${STAND[k][0]}%`, top: `${STAND[k][1]}%` }}>{s
      ? <button type="button" onClick={() => onOpen(s)}><Face mlb={stats?.players[s.playerId]?.[1]} size="md" /><span><b>{s.name.split(' ').slice(1).join(' ') || s.name}</b><small>{placeName(p)}, {s.pts}</small></span></button>
      : <span class="nobody"><b>{placeName(p)}</b><small>Open</small></span>}</div>)}</div>;
}
