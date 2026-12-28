export const slotsLeft = (draft, settings, teamId, type) => settings[type + 'Slots'] - (draft.counts?.[`${teamId}_${type}`] || 0);

// Who gets picked when time runs out: the first available player in the team's queue,
// otherwise the best projected player, discounting anyone who may not play.
export function chooseAuto({ stats, taken, queue, draft, settings, teamId }) {
  const left = (t) => slotsLeft(draft, settings, teamId, t);
  for (const q of queue || []) if (!taken.has(q.id) && left(q.type) > 0) return { player: { id: q.id, name: q.name }, type: q.type };
  const type = left('hr') > 0 ? 'hr' : 'hbp', i = type === 'hr' ? 0 : 1;
  let best = null, top = -1;
  for (const [id, p] of Object.entries(stats.players)) {
    if (taken.has(Number(id))) continue;
    const j = stats.proj?.[id], v = j ? j[i] * (j[2] ?? 1) : (stats.prior[id]?.[i] || 0) * (stats.proj ? 0 : 1);
    if (v > top) { top = v; best = { id: Number(id), name: p[0] }; }
  }
  return best && { player: best, type };
}

export const deadline = (draft) => (draft?.status === 'active' && draft.pickSeconds && draft.turnStartedAt?.toMillis ? draft.turnStartedAt.toMillis() + draft.pickSeconds * 1000 : null);

export const TIMES = [[0, 'No timer'], [30, '30 seconds'], [60, '1 minute'], [90, '90 seconds'], [120, '2 minutes'], [300, '5 minutes'], [3600, '1 hour'], [28800, '8 hours']];
export const clockText = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
};
