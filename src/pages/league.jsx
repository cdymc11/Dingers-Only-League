import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as db from '../db.js';
import { DEFAULT_SETTINGS } from '../lib/scoring.js';
import { baseballToday } from '../lib/mlb.js';
import { useStats } from '../stats.js';
import { Badge, Btn, Empty, Icon, Loading, Top, useSave } from '../ui.jsx';
import { Overview, Standings, MovesPage, Players, Recent, TeamPage, PlayerSheet, Longest, DraftValue } from './season.jsx';
import { Draft, useAutoDraft } from './draft.jsx';
import { More, History, Rules, People } from './more.jsx';
import { Commish } from './commish.jsx';

const go = (p) => { location.hash = p; };
const NEED = ['league', 'draft', 'members', 'teams', 'players', 'moves'];
const ICONS = {
  league: 'M3 11.5L12 4l9 7.5M5.5 10v10h13V10M10 20v-6h4v6', team: 'M12 3l8 3v6c0 5-3 8-8 10-5-2-8-5-8-10V6z', players: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5L21 21',
  draft: 'M4 6h16M4 12h9M4 18h9M18 11v8M14 15h8', recent: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l4 2', more: 'M4 7h16M4 12h16M4 17h16',
};
const PAGES = { overview: Overview, standings: Standings, projected: Standings, moves: MovesPage, history: History, players: Players, longest: Longest, value: DraftValue, recent: Recent, team: TeamPage, draft: Draft, more: More, rules: Rules, people: People, commish: Commish };

export function League({ id, tab, arg, sub, user, leagues }) {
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

  if (lost) return <><Top title="League" back={() => go('/')} /><main class="page"><Empty title="You can’t open this league">It may have been deleted, or the commissioner may have removed you. If neither sounds right, check your connection and try again.</Empty>
    <div class="row-btns"><Btn onClick={() => go('/')}>My leagues</Btn>{lost !== 'unavailable' && entry && <Btn onClick={() => { db.forgetLeague(id); go('/'); }}>Take it off my list</Btn>}</div></main></>;
  if (!ctx) return <Loading text="Opening the league" />;

  // Rosters entered by hand skip the draft, so don't keep offering it all season.
  const drafting = ctx.drafting = ctx.draft?.status !== 'done' && !(ctx.spots.length && (!ctx.draft || ctx.draft.status === 'setup'));
  const nav = [['league', 'League', 'overview'], ['team', 'My team'], ['players', 'Players'], drafting ? ['draft', 'Draft'] : ['recent', 'Scores'], ['more', 'More']];
  const on = tab === 'team' ? (!arg || arg === ctx.myTeam?.id ? 'team' : 'league') : tab === 'players' || tab === nav[3][0] ? tab : ['draft', 'recent', 'more', 'rules', 'people', 'commish'].includes(tab) ? 'more' : 'league';
  const Page = PAGES[tab] || Overview;
  const myTurn = ctx.draft?.status === 'active' && ctx.myTeam && ctx.draft.order[ctx.draft.current] === ctx.myTeam.id;
  const locked = !ctx.myTeam && !(ctx.isCommish && ['commish', 'people', 'more'].includes(tab));
  ctx.blocked = locked && ctx.teams.some((t) => !t.ownerUid);
  ctx.notice = <>{error && !stats && <p class="note">{error}</p>}
    {myTurn && tab !== 'draft' && <a class="banner" href={`#/l/${id}/draft`}>You’re on the clock. Make your pick.</a>}
    {locked && <PickTeam ctx={ctx} />}</>;

  return <>
    <Page ctx={ctx} tab={tab} arg={arg} sub={sub} />
    <nav class="tabs" aria-label="Main">{nav.map(([k, t, to]) => <a key={k} href={`#/l/${id}/${to || k}`} aria-current={on === k ? 'page' : undefined}><Icon d={ICONS[k]} />{t}</a>)}</nav>
    {player && <PlayerSheet ctx={ctx} {...player} onClose={() => setPlayer(null)} />}
  </>;
}

function PickTeam({ ctx }) {
  const [busy, run] = useSave();
  const open = ctx.teams.filter((t) => !t.ownerUid);
  if (!open.length) return <p class="note">Every team is taken, so you’re just watching. Ask the commissioner to add a team for you.</p>;
  return <section><h2 class="title">Pick your team</h2><p class="muted">You can change the name and logo afterward.</p>
    <ul class="list card flush">{open.map((t) => <li key={t.id} class="prow"><Badge team={t} /><div class="who"><b>{t.name}</b></div><Btn kind="mini primary" busy={busy} aria-label={`Take ${t.name}`} onClick={() => run(() => db.claimTeam(ctx.id, t.id), `${t.name} is yours`)}>Take it</Btn></li>)}</ul></section>;
}
