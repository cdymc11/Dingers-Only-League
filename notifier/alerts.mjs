// Works out who hears about what. No sending here, so it can be tested on its own.
export const fresh = (games, sent) => {
  const out = [], counts = {};
  for (const g of games) for (const [playerId, hr, hbp] of g.hits) for (const [type, n] of [['hr', hr], ['hbp', hbp]]) {
    if (!n) continue;
    const key = `${g.id}_${playerId}_${type}`, before = sent[key] || 0;
    counts[key] = Math.max(n, before);
    if (n > before) out.push({ playerId, type, n: n - before });
  }
  return { events: out, counts: { ...sent, ...counts } };
};

const counts = (spot, league, day) => (!spot.addedOn || spot.addedOn <= day) && (!spot.droppedOn || day < spot.droppedOn)
  && (!league.settings?.startDate || league.settings.startDate <= day);

// leagues: [{ id, name, settings, spots, teams: {id: team}, members: Set }]
export function messagesFor(person, leagues, events, day) {
  const hits = [];
  for (const e of events) for (const l of leagues) {
    if (!l.members.has(person.uid)) continue;
    for (const s of l.spots) {
      if (s.playerId !== e.playerId || s.type !== e.type || !counts(s, l, day)) continue;
      const team = l.teams[s.teamId], mine = team?.ownerUid === person.uid;
      if (team && (mine || person.mode === 'league')) hits.push({ e, name: s.name, team: team.name, league: l, mine });
    }
  }
  if (!hits.length) return [];
  const url = `/#/l/${hits[0].league.id}/recent`;
  const what = (h) => (h.e.type === 'hr' ? (h.e.n > 1 ? `${h.name} hit ${h.e.n} homers` : `${h.name} went deep`) : `${h.name} got plunked`);
  // One alert per player, even if he's on their team in two leagues.
  const byPlayer = new Map();
  for (const h of hits) { const k = `${h.e.playerId}_${h.e.type}`; byPlayer.set(k, [...(byPlayer.get(k) || []), h]); }
  if (byPlayer.size > 3) return [{ title: `${byPlayer.size} of ${hits.every((h) => h.mine) ? 'your' : 'the league’s'} players scored`, body: [...byPlayer.values()].map(([h]) => h.name).join(', '), url, tag: `sum-${Date.now()}` }];
  return [...byPlayer].map(([k, hs]) => ({
    title: `${hs[0].e.type === 'hr' ? '💣' : '🤕'} ${what(hs[0])}`,
    body: hs.map((h) => `${h.mine ? 'Points for' : 'For'} ${h.team} in ${h.league.name}`).join('\n'),
    url: `/#/l/${hs[0].league.id}/recent`, tag: `${k}-${Date.now()}`,
  }));
}

// Only ever send to real push services.
export const realPush = (endpoint) => {
  try { const u = new URL(endpoint); return u.protocol === 'https:' && /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname); } catch { return false; }
};
