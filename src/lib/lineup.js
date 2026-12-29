// Two kinds of league. "Any position" has HR spots and HBP spots. "Full lineup" (settings.lineup) splits the HR spots
// into real positions, and only someone who plays there can fill one.
// A "place" is where a player goes: 'hbp', 'hr' (any position), or one of SPOTS.
export const SPOTS = ['C', '1B', '2B', '3B', 'SS', 'OF', 'DH'];
export const FULL = { C: 1, '1B': 1, '2B': 1, '3B': 1, SS: 1, OF: 3, DH: 1 };

// MLB lists one main position per player. Anyone without a usual spot, such as a two-way player, is a DH. Pitchers have none.
export const homeSpot = (pos) => (pos === 'P' ? null : SPOTS.includes(pos) ? pos : ['LF', 'CF', 'RF'].includes(pos) ? 'OF' : 'DH');
export const plays = (pos, place) => place === 'hr' || (pos !== 'P' && (place === 'hbp' || place === 'DH' || homeSpot(pos) === place));

export const typeOf = (place) => (place === 'hbp' ? 'hbp' : 'hr');
export const placeOf = (spot) => spot.slot || spot.type;
export const placeName = (place) => (place === 'hr' ? 'HR' : place === 'hbp' ? 'HBP' : place);
export const roomFor = (settings, place) => Number(place === 'hbp' ? settings.hbpSlots : settings.lineup ? settings.lineup[place] : place === 'hr' && settings.hrSlots) || 0;
export const places = (settings) => [...(settings.lineup ? SPOTS : ['hr']), 'hbp'].filter((p) => roomFor(settings, p) > 0);
export const lineupSize = (lineup) => SPOTS.reduce((n, s) => n + (Number(lineup[s]) || 0), 0);
export const lineupText = (settings) => places(settings).map((p) => (roomFor(settings, p) > 1 ? `${roomFor(settings, p)} ${placeName(p)}` : placeName(p))).join(', ');

// Where a player would go: their own spot first, then DH. Null when nothing is open. `left` says how many of a place are open.
export function placeFor(settings, type, home, left) {
  if (type === 'hbp') return left('hbp') > 0 ? 'hbp' : null;
  if (!settings.lineup) return left('hr') > 0 ? 'hr' : null;
  return home ? [home, 'DH'].find((p) => left(p) > 0) || null : null;
}
