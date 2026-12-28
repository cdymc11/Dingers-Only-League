import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as db from '../db.js';
import { DEFAULT_SETTINGS } from '../lib/scoring.js';
import { baseballToday } from '../lib/mlb.js';
import { useStats } from '../stats.js';
import { Badge, Btn, Empty, Loading, toast, useSave } from '../ui.jsx';
import { Standings, Players, Recent, TeamPage, PlayerSheet } from './season.jsx';
import { Draft, useAutoDraft } from './draft.jsx';
import { More, Projected, History, Rules, People } from './more.jsx';
import { Commish } from './commish.jsx';

const go = (p) => { location.hash = p; };
const NEED = ['league', 'draft', 'members', 'teams', 'players', 'moves'];
const ICONS = {
  standings: 'M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7', players: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8M4 21c1-5 4-7 8-7s7 2 8 7',
  recent: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l4 2', draft: 'M5 4h14v17H5zM9 2h6v4H9zM8 11h8M8 15h5', team: 'M12 3l8 3v6c0 5-3 8-8 10-5-2-8-5-8-10V6z', more: 'M4 7h16M4 12h16M4 17h16',
};

export function League({ id, tab, arg, user, leagues }) {
  const [d, setD] = useState({});
  const [lost, setLost] = useState(null);
  const [player, setPlayer] = useState(null);
  useEffect(() => db.watchLeague(id, (k, v) => setD((x) => ({ ...x, [k]: v })), (e) => setLost(e.code || 'error')), [id]);
  const [queue, showQueue] = useState(null); // null until loaded, which is not the same as empty
  // Quick taps build on each other instead of on whatever was last drawn.
  const queueNow = useRef(null);
  const setQueue = (q) => { queueNow.current = q; showQueue(q); };
  const editQueue = async (teamId, fn) => { if (!queueNow.current) throw new Error('Your queue is still loading. Try again in a moment.'); const q = fn(queueNow.current); setQueue(q); return db.saveQueue(id, teamId, q); };
  const { stats, games, error, live } = useStats(d.league?.season);
  const entry = leagues.find((l) => l.id === id);
  useEffect(() => { if (d.league && entry && entry.name !== d.league.name) db.syncName(id, d.league.name).catch(() => {}); }, [d.league?.name, entry?.name]);
  const ready = NEED.every((k) => d[k] !== undefined);
  const myTeamId = d.teams?.find((t) => t.ownerUid === user.uid)?.id;
  useEffect(() => { setQueue(null); if (myTeamId) return db.watchQueue(id, myTeamId, setQueue); }, [id, myTeamId]);

  const ctx = useMemo(() => {
    if (!ready) return null;
    const names = Object.fromEntries(d.members.map((m) => [m.id, m.name]));
    const teams = d.teams.map((t) => ({ ...t, owner: names[t.ownerUid] || '' })).sort((a, b) => a.sort - b.sort);
    const settings = { ...DEFAULT_SETTINGS, ...d.league.settings };
    const spots = d.players;
    return { id, league: { ...d.league, settings }, settings, draft: d.draft, members: d.members, moves: d.moves, teams, spots,
      teamOf: Object.fromEntries(teams.map((t) => [t.id, t])), myTeam: teams.find((t) => t.ownerUid === user.uid),
      taken: new Set(spots.filter((s) => !s.droppedOn).map((s) => s.playerId)),
      isCommish: d.league.ownerUid === user.uid, queue: queue || [], queueReady: !!queue, editQueue, user, stats, games, live, today: baseballToday(), openPlayer: setPlayer };
  }, [d, stats, games, live, user, queue]);
  useAutoDraft(ctx);

  if (lost) return <main class="page"><Empty title="You can’t open this league">It may have been deleted, or the commissioner may have removed you. If neither sounds right, check your connection and try again.</Empty>
    <div class="row-btns"><Btn onClick={() => go('/')}>My leagues</Btn>{lost !== 'unavailable' && entry && <Btn onClick={() => { db.forgetLeague(id); go('/'); }}>Take it off my list</Btn>}</div></main>;
  if (!ctx) return <Loading text="Opening the league" />;

  const drafting = ctx.draft?.status !== 'done';
  const nav = [['standings', 'Standings'], ['players', 'Players'], ['recent', 'Recent'], drafting ? ['draft', 'Draft'] : ['team', 'My team'], ['more', 'More']];
  const on = ['projected', 'history', 'rules', 'people', 'commish'].includes(tab) || (tab === 'draft' && !drafting) ? 'more' : tab;
  const Page = { standings: Standings, players: Players, recent: Recent, team: TeamPage, draft: Draft, more: More, projected: Projected, history: History, rules: Rules, people: People, commish: Commish }[tab] || Standings;
  const myTurn = ctx.draft?.status === 'active' && ctx.myTeam && ctx.draft.order[ctx.draft.current] === ctx.myTeam.id;
  const locked = !ctx.myTeam && !(ctx.isCommish && ['commish', 'people', 'more'].includes(tab));

  return <>
    <header class="top"><button type="button" onClick={() => go('/')} aria-label="My leagues">‹</button><h1>{ctx.league.name}</h1>{live ? <span class="live">Live</span> : <span class="season">{ctx.league.season}</span>}</header>
    <main class="page league">
      {error && !stats && <p class="note">{error}</p>}
      {myTurn && tab !== 'draft' && <a class="banner" href={`#/l/${id}/draft`}>You’re on the clock. Make your pick.</a>}
      {locked && <PickTeam ctx={ctx} />}
      {!(locked && ctx.teams.some((t) => !t.ownerUid)) && <Page ctx={ctx} arg={arg} />}
    </main>
    <nav class="tabs" aria-label="League">{nav.map(([k, t]) => <a key={k} href={`#/l/${id}/${k}`} aria-current={on === k ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[k]} /></svg>{t}</a>)}</nav>
    {player && <PlayerSheet ctx={ctx} {...player} onClose={() => setPlayer(null)} />}
  </>;
}

function PickTeam({ ctx }) {
  const [busy, run] = useSave();
  const open = ctx.teams.filter((t) => !t.ownerUid);
  if (!open.length) return <p class="note">Every team is taken, so you’re just watching. Ask the commissioner to add a team for you.</p>;
  return <section><h2 class="title">Pick your team</h2><p class="muted">You can change the name and badge afterward.</p>
    <ul class="list card flush">{open.map((t) => <li key={t.id} class="prow"><Badge team={t} /><div class="who"><b>{t.name}</b></div><Btn kind="mini gold" busy={busy} aria-label={`Take ${t.name}`} onClick={() => run(() => db.claimTeam(ctx.id, t.id), `${t.name} is yours`)}>Take it</Btn></li>)}</ul></section>;
}
