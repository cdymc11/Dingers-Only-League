import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as db from '../db.js';
import { DEFAULT_SETTINGS } from '../lib/scoring.js';
import { baseballToday } from '../lib/mlb.js';
import { useStats } from '../stats.js';
import { Badge, Btn, Empty, Icon, Loading, Top, useSave } from '../ui.jsx';
import { Home, MovesPage, Players, Recent, TeamPage, PlayerSheet, Longest } from './season.jsx';
import { CaughtLooking, Draft, useAutoDraft } from './draft.jsx';
import { LeaguePage, History, Rules, People } from './more.jsx';
import { Commish } from './commish.jsx';

const go = (p) => { location.hash = p; };
const NEED = ['league', 'draft', 'members', 'teams', 'players', 'moves'];
const PAGES = { standings: Home, projected: Home, moves: MovesPage, history: History, players: Players, longest: Longest, recent: Recent, team: TeamPage, draft: Draft, league: LeaguePage, rules: Rules, people: People, commish: Commish };

export function League({ id, tab, arg, sub, user, leagues }) {
  const [d, setD] = useState({});
  const [lost, setLost] = useState(null);
  const [player, setPlayer] = useState(null);
  useEffect(() => db.watchLeague(id, (k, v) => setD((x) => ({ ...x, [k]: v })), (e) => setLost(e.code || 'error')), [id]);
  const [queue, showQueue] = useState(null); // null until loaded, which is not the same as empty
  // Quick taps build on each other instead of on whatever was last drawn.
  const queueNow = useRef(null);
  const setQueue = (q) => { queueNow.current = q; showQueue(q); };
  const editQueue = async (teamId, fn) => { if (!queueNow.current) throw new Error('Your on deck list is still loading. Try again in a moment.'); const q = fn(queueNow.current); setQueue(q); return db.saveQueue(id, teamId, q); };
  const onScreen = useRef(); onScreen.current = d.draft;
  const watch = useRef(), step = d.draft?.status, inRoom = tab === 'draft';
  useEffect(() => {
    if (!step || step === 'done' || (step === 'setup' && !inRoom)) return;
    const w = watch.current = db.keepDraftLive(id, () => onScreen.current, inRoom ? 5000 : 15000);
    return () => { watch.current = null; w.stop(); };
  }, [id, step, inRoom]);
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
      isCommish: d.league.ownerUid === user.uid, queue: queue || [], queueReady: !!queue, editQueue, checkDraft: () => watch.current?.soon(), user, leagues, stats, games, live, today: baseballToday(), openPlayer: setPlayer };
  }, [d, stats, games, live, user, queue, leagues]);
  useAutoDraft(ctx);

  if (lost) return <><Top title="League" back={() => go('/')} /><main class="page"><Empty title="You can’t open this league">It may have been deleted, or the commissioner may have removed you. If neither sounds right, check your connection and try again.</Empty>
    <div class="row-btns"><Btn onClick={() => go('/')}>My leagues</Btn>{lost !== 'unavailable' && entry && <Btn onClick={() => { db.forgetLeague(id); go('/'); }}>Take it off my list</Btn>}</div></main></>;
  if (!ctx) return <Loading text="Opening the league" />;

  // Rosters entered by hand skip the draft, so don't keep offering it all season.
  const drafting = ctx.drafting = ctx.draft?.status !== 'done' && !(ctx.spots.length && (!ctx.draft || ctx.draft.status === 'setup'));
  // A league has no scores until its draft is done, so Draft borrows that spot.
  const nav = [['home', 'Home', 'standings'], drafting ? ['draft', 'Draft'] : ['recent', 'Scores'], ['team', 'My team'], ['players', 'Players'], ['league', 'League']];
  const on = { recent: drafting ? 'home' : 'recent', team: !arg || arg === ctx.myTeam?.id ? 'team' : 'home', players: 'players', longest: 'players', draft: drafting ? 'draft' : 'league', league: 'league', moves: 'league', rules: 'league', people: 'league', commish: 'league' }[tab] || 'home';
  const Page = PAGES[tab] || Home;
  const myTurn = ctx.draft?.status === 'active' && ctx.myTeam && ctx.draft.order[ctx.draft.current] === ctx.myTeam.id;
  const locked = !ctx.myTeam && !(ctx.isCommish && ['commish', 'people', 'league'].includes(tab));
  ctx.blocked = locked && ctx.teams.some((t) => !t.ownerUid);
  ctx.notice = <>{error && !stats && <p class="note">{error}</p>}
    {myTurn && tab !== 'draft' && <a class="banner" href={`#/l/${id}/draft`}>You’re on the clock. Make your pick.</a>}
    {locked && <PickTeam ctx={ctx} />}</>;

  return <>
    <Page ctx={ctx} tab={tab} arg={arg} sub={sub} />
    <CaughtLooking key={id} ctx={ctx} />
    <nav class="tabs" aria-label="Main">{nav.map(([k, t, to]) => <a key={k} href={`#/l/${id}/${to || k}`} aria-current={on === k ? 'page' : undefined}><Icon name={k} />{t}</a>)}</nav>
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
