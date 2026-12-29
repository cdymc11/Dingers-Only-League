import { useEffect, useRef, useState } from 'preact/hooks';
import * as db from '../db.js';
import { TIMES, chooseAuto, clockText, deadline, queuedHome, slotsLeft } from '../lib/draft.js';
import { homeSpot, lineupText, placeFor, placeName, placeOf, places, plays, roomFor, typeOf } from '../lib/lineup.js';
import { Badge, Btn, Confirm, Empty, Field, Icon, Loading, PlayerPicker, Face, Kay, Seg, SpotPicker, Sheet, Shell, Tiles, Top, plural, toast, useSave } from '../ui.jsx';

// When time runs out, whichever phone is around makes the pick: the owner's first, then
// the commissioner's, then anyone's. The database lets only one through.
export function useAutoDraft(ctx) {
  const latest = useRef(); latest.current = ctx;
  const role = useRef(3500 + Math.random() * 3000);
  const d = ctx?.draft, due = ctx ? deadline(d) : null, on = !!(due && d.autoPick && ctx.stats && ctx.members.some((m) => m.id === ctx.user.uid));
  useEffect(() => { if (due) db.syncClock().catch(() => {}); }, [!!due]);
  useEffect(() => {
    if (!on) return;
    let timer, dead = false;
    const at = d.current, teamId = d.order[at], mine = ctx.myTeam?.id === teamId;
    const wait = () => { const left = due + (mine ? 800 : ctx.isCommish ? 2000 : role.current) - db.serverNow(); timer = setTimeout(left > 60e3 ? wait : fire, Math.min(60e3, Math.max(0, left))); };
    const fire = async () => {
      const c = latest.current;
      if (dead || c.draft.current !== at || c.draft.status !== 'active') return;
      try {
        const queue = mine && c.queueReady ? c.queue : await db.getQueue(c.id, teamId);
        const pick = chooseAuto({ stats: c.stats, taken: c.taken, queue, draft: c.draft, settings: c.settings, teamId });
        if (pick) await db.makePick(c.league, pick.player, pick.place, at, true);
      } catch (e) { console.warn('Auto-pick will retry:', e.code || e.message); if (!dead) timer = setTimeout(fire, 5000); }
    };
    wait();
    return () => { dead = true; clearTimeout(timer); };
  }, [on, due, d?.current]);
}

function Countdown({ draft }) {
  const [, tick] = useState(0);
  const due = deadline(draft);
  useEffect(() => { if (!due) return; const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, [due]);
  if (!due) return null;
  const left = due - db.serverNow();
  return <span class={'timer' + (left < 10e3 ? ' hurry' : '')} role="timer">{left > 0 ? <Tiles n={clockText(left)} /> : <b>{draft.autoPick ? 'Auto-picking…' : 'Time’s up'}</b>}</span>;
}

function ClockFields({ f, setF }) {
  return <div class="card"><Field label="Time per pick"><select value={f.pickSeconds} onChange={(e) => setF({ ...f, pickSeconds: Number(e.target.value) })}>{TIMES.map(([s, t]) => <option key={s} value={s}>{t}</option>)}</select></Field>
    {f.pickSeconds > 0 && <><label class="check"><input type="checkbox" checked={f.autoPick} onChange={(e) => setF({ ...f, autoPick: e.target.checked })} />Auto-pick when time runs out</label>
      <p class="muted">{f.autoPick ? 'Takes the top available player that team has on deck, or the best projected one. At least one person needs the app open.' : 'The clock is just a nudge. You can step in and pick for anyone.'}</p></>}</div>;
}

const toggleIn = (ctx) => (p) => {
  ctx.editQueue(ctx.myTeam.id, (q) => (q.some((x) => x.id === p.id) ? q.filter((x) => x.id !== p.id) : [...q.filter((x) => !ctx.taken.has(x.id)), p])).catch((e) => toast(db.friendly(e), true));
};

// What to list while drafting, and where each player would go. `left` counts open spots.
const hrPlaces = (settings) => places(settings).filter((p) => p !== 'hbp');
const openHr = (settings, left) => hrPlaces(settings).reduce((n, p) => n + Math.max(0, left(p)), 0);
const spotFilter = (settings, want, left) => settings.lineup && ((pos) => (want === 'all' ? !!placeFor(settings, 'hr', homeSpot(pos), left) : plays(pos, want)));

function Queue({ ctx, onPick, placeIn }) {
  const list = ctx.queue.filter((x) => !ctx.taken.has(x.id));
  const [busy, run] = useSave();
  const save = (l) => run(() => ctx.editQueue(ctx.myTeam.id, () => l));
  const swap = (i, j) => { const n = [...list]; [n[i], n[j]] = [n[j], n[i]]; save(n); };
  if (!ctx.queueReady) return <Loading text="Checking who’s on deck" />;
  if (!list.length) return <Empty title="Nobody on deck">Tap the star next to a player to line him up. Only you can see this list until an auto-pick needs it.</Empty>;
  return <ol class="list card flush queue">{list.map((p, i) => <li key={p.id} class="prow"><span class="rk">{i + 1}</span><Face mlb={ctx.stats?.players[p.id]?.[1]} /><div class="who"><b>{p.name}</b><small>{[ctx.settings.lineup ? (p.type === 'hbp' ? 'HBP' : ctx.stats?.players[p.id]?.[2]) : p.type.toUpperCase(), ctx.stats?.players[p.id]?.[1], onPick && !placeIn(p) && 'no open spot'].filter(Boolean).join(', ')}</small></div>
    {!onPick && <><Btn kind="mini" busy={busy} disabled={!i} aria-label={`Move ${p.name} up`} onClick={() => swap(i, i - 1)}><Icon name="up" /></Btn><Btn kind="mini" busy={busy} disabled={i === list.length - 1} aria-label={`Move ${p.name} down`} onClick={() => swap(i, i + 1)}><Icon name="down" /></Btn><Btn kind="mini" busy={busy} aria-label={`Take ${p.name} off deck`} onClick={() => save(list.filter((x) => x.id !== p.id))}><Icon name="close" /></Btn></>}
    {onPick && placeIn(p) && <Btn kind="mini primary" aria-label={`Draft ${p.name}`} onClick={() => onPick(p)}>Draft</Btn>}</li>)}</ol>;
}

// Before the draft: browse and line players up.
function Prep({ ctx, view }) {
  const { settings } = ctx;
  const [type, setType] = useState('hr'), [spot, setSpot] = useState('all'), left = (p) => (p === 'all' ? openHr(settings, left) : roomFor(settings, p));
  const types = [['hr', 'HR'], ['hbp', 'HBP']].filter(([k]) => settings[k + 'Slots'] > 0);
  const t = types.some(([k]) => k === type) ? type : types[0]?.[0] || 'hr';
  if (view !== 'queue' && settings.lineup) return <><SpotPicker list={places(settings)} left={left} value={spot} onChange={setSpot} />
    <PlayerPicker key={typeOf(spot)} drafting stats={ctx.stats} taken={ctx.taken} type={typeOf(spot)} fits={spotFilter(settings, spot, left)} queue={ctx.queueReady ? ctx.queue : null} onQueue={toggleIn(ctx)} /></>;
  return <>{view === 'queue' ? <Queue ctx={ctx} /> : <>{types.length > 1 && <Seg label="Position" value={t} onChange={setType} options={types} />}<PlayerPicker drafting stats={ctx.stats} taken={ctx.taken} type={t} queue={ctx.queueReady ? ctx.queue : null} onQueue={toggleIn(ctx)} /></>}</>;
}

export function Draft({ ctx }) {
  const { draft, league, isCommish } = ctx;
  const [tab, setTab] = useState(isCommish ? 'setup' : 'all');
  if (!draft || draft.status === 'setup') {
    // The same tabs as the live draft, so nothing moves on draft day.
    const tabs = [isCommish && ['setup', 'Set up'], ['all', 'Players'], ['queue', `On deck (${ctx.queue.filter((x) => !ctx.taken.has(x.id)).length})`]].filter(Boolean);
    const wrap = (title, sub, x) => <Shell plain ctx={ctx} top={<Top title={title} sub={sub} />} tabs={ctx.myTeam && <Seg under label="View" value={tab} onChange={setTab} options={tabs} />}>{x}</Shell>;
    if (isCommish) return wrap('Draft', league.name, <section>{tab !== 'setup' && ctx.myTeam ? <Prep ctx={ctx} view={tab} /> : <Setup ctx={ctx} />}</section>);
    return wrap('Get ready to draft', league.name, <section><p class="muted">Your commissioner starts the draft. Until then, star the players you want and put them in order.</p>{ctx.myTeam && <Prep ctx={ctx} view={tab} />}</section>);
  }
  return <Room ctx={ctx} key={league.id} />;
}

function Setup({ ctx }) {
  const { teams, settings, id, league, spots } = ctx;
  const [ids, setIds] = useState(teams.map((t) => t.id));
  const [format, setFormat] = useState('snake');
  const [clock, setClock] = useState({ pickSeconds: 90, autoPick: true });
  const [ask, setAsk] = useState(false);
  const live = [...ids.filter((x) => ctx.teamOf[x]), ...teams.map((t) => t.id).filter((x) => !ids.includes(x))];
  const swap = (i, j) => { const n = [...live]; [n[i], n[j]] = [n[j], n[i]]; setIds(n); };
  const shuffle = () => { const n = [...live]; for (let i = n.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [n[i], n[j]] = [n[j], n[i]]; } setIds(n); };
  const rounds = Number(settings.hrSlots) + Number(settings.hbpSlots), open = teams.filter((t) => !t.ownerUid).length;
  return <section><h2 class="title">Set up the draft</h2>
    <p class="muted">{plural(rounds, 'round')}: {settings.lineup ? lineupText(settings) : `${settings.hrSlots} HR and ${settings.hbpSlots} HBP per team`}. Change that under Commissioner before you start.</p>
    <Seg label="Draft format" value={format} onChange={setFormat} options={[['snake', 'Snake'], ['straight', 'Same order']]} />
    <ClockFields f={clock} setF={setClock} />
    <div class="head"><h3 class="sub">Draft order</h3><Btn kind="mini" onClick={shuffle}>Shuffle</Btn></div>
    <ol class="list card flush">{live.map((t, i) => <li key={t} class="prow"><span class="rk">{i + 1}</span><Badge team={ctx.teamOf[t]} /><div class="who"><b>{ctx.teamOf[t].name}</b><small>{ctx.teamOf[t].owner || 'No owner yet'}</small></div>
      <Btn kind="mini" aria-label={`Move ${ctx.teamOf[t].name} up`} disabled={!i} onClick={() => swap(i, i - 1)}><Icon name="up" /></Btn><Btn kind="mini" aria-label={`Move ${ctx.teamOf[t].name} down`} disabled={i === live.length - 1} onClick={() => swap(i, i + 1)}><Icon name="down" /></Btn></li>)}</ol>
    {spots.length > 0 && <p class="note">Rosters already have players. Clear them under Commissioner before drafting.</p>}
    <Btn kind="primary wide" disabled={!!spots.length || rounds < 1} onClick={() => setAsk(true)}>Start the draft</Btn>
    {ask && <Confirm title="Start the draft?" action="Start" onClose={() => setAsk(false)} onYes={() => db.startDraft(league, live, format, clock)}
      text={`${ctx.teamOf[live[0]].name} picks first.${open ? ` ${plural(open, 'team')} ${open === 1 ? 'has' : 'have'} no owner, so ${clock.pickSeconds && clock.autoPick ? 'auto-pick or you' : 'you'} will pick for ${open === 1 ? 'it' : 'them'}.` : ''}`} />}
  </section>;
}

function Room({ ctx }) {
  const { draft, league, settings, teamOf, spots, myTeam, isCommish, stats, taken, id } = ctx;
  const [view, setView] = useState('pick');
  const [want, setWant] = useState(settings.lineup ? 'all' : 'hr');
  const [pick, setPick] = useState(null);
  const [clock, setClock] = useState(null);
  const [busy, run] = useSave();
  const done = draft.status === 'done', upId = draft.order[draft.current], up = teamOf[upId];
  const myTurn = !done && draft.status === 'active' && up && up.id === myTeam?.id;
  const left = (t, place) => (place === 'all' ? openHr(settings, (p) => left(t, p)) : slotsLeft(draft, settings, t, place));
  // Spots are counted for whoever this phone can pick for, otherwise for your own team.
  const whose = myTurn || isCommish || !myTeam ? upId : myTeam.id, full = !done && left(whose, want) <= 0;
  const place = settings.lineup ? (!full ? want : ['all', 'hbp'].find((p) => left(whose, p) > 0) || 'all') : done || !(myTurn || isCommish) || !full ? want : want === 'hr' ? 'hbp' : 'hr';
  const type = typeOf(place), placeIn = (p, t = p.type) => placeFor(settings, t, queuedHome(p, stats), (x) => left(upId, x));
  const n = new Set(draft.order).size, picked = new Map(spots.filter((s) => s.pickNo !== null).map((s) => [s.pickNo, s]));
  const nextMine = myTeam ? draft.order.findIndex((t, i) => i >= draft.current && t === myTeam.id) - draft.current : -1;
  const canPick = draft.status === 'active' && (myTurn || isCommish);
  const choose = (p, to) => to && setPick({ p, place: to, type: typeOf(to), at: draft.current });
  const [myPicks, setMyPicks] = useState(0); // a new finder after each pick clears the search
  const inQueue = ctx.queue.filter((x) => !taken.has(x.id)).length;
  useEffect(() => { document.title = myTurn ? 'You’re up! Dingers Only' : 'Dingers Only'; return () => { document.title = 'Dingers Only'; }; }, [myTurn]);
  const from = Math.max(0, draft.current - 2), lineup = done ? [] : draft.order.slice(from, from + 12).map((t, j) => ({ t, i: from + j }));
  const strip = useRef();
  useEffect(() => { const el = strip.current?.querySelector('[data-now]'); if (el) strip.current.scrollLeft = Math.max(0, el.offsetLeft - 92); }, [draft.current, done]);
  const top = done ? <Top title="Play ball!" sub={`Draft complete. ${draft.order.length} picks are in.`} back />
    : <Top name={myTurn ? '' : up?.name} title={myTurn ? <span class="swoosh">You’re on the clock</span> : `${up?.name || 'A removed team'} is up`} sub={`Round ${Math.floor(draft.current / n) + 1}, pick ${(draft.current % n) + 1}${draft.status === 'paused' ? ', rain delay' : ''}`} right={<Countdown draft={draft} />}>
      <ol class="strip" ref={strip}>{lineup.map(({ t, i }) => <li key={i} data-now={i === draft.current ? '' : undefined} class={i === draft.current ? 'now' : ''}><Badge team={teamOf[t]} /><b>{t === myTeam?.id ? 'You' : teamOf[t]?.name || 'Removed'}</b><small>{picked.get(i)?.name.split(' ').slice(1).join(' ') || (i === draft.current ? 'Now' : `Pick ${i + 1}`)}</small></li>)}</ol></Top>;
  return <Shell plain ctx={ctx} top={top} tabs={!done && <Seg under label="View" value={view} onChange={setView} options={[['pick', 'Players'], myTeam && ['queue', `On deck (${inQueue})`], ['board', 'Board']].filter(Boolean)} />}><section>
    {!done && <p class="muted" aria-live="polite">{myTurn ? settings.lineup ? `Pick a player. ${plural(left(upId, 'all') + left(upId, 'hbp'), 'spot')} to fill.` : `Pick a player. ${left(upId, 'hr')} HR and ${left(upId, 'hbp')} HBP to go.` : nextMine === 1 ? 'You’re on deck.' : nextMine === 2 ? 'You’re in the hole.' : nextMine > 2 ? `You pick in ${nextMine}.` : isCommish ? `You can pick for ${up?.owner || 'them'}.` : 'Watching live.'}</p>}
    {isCommish && <div class="row-btns tight">{!done && <Btn kind="mini" busy={busy} onClick={() => run(() => db.setDraft(id, { status: draft.status === 'paused' ? 'active' : 'paused' }))}>{draft.status === 'paused' ? 'Resume' : 'Pause'}</Btn>}
      {!done && <Btn kind="mini" onClick={() => setClock({ pickSeconds: draft.pickSeconds || 0, autoPick: !!draft.autoPick })}>Timer</Btn>}
      <Btn kind="mini" busy={busy} disabled={!draft.current || ctx.moves.length > 0} onClick={() => run(() => db.undoPick(id, spots), 'Last pick undone')}>Undo last pick</Btn></div>}
    {!done && view === 'queue' && myTeam ? <Queue ctx={ctx} placeIn={placeIn} onPick={myTurn ? (p) => choose(p, placeIn(p)) : null} />
      : !done && view === 'pick' ? <>{settings.lineup ? <SpotPicker list={places(settings)} left={(p) => left(whose, p)} value={place} onChange={setWant} /> : <Seg label="Position" value={type} onChange={setWant} options={[['hr', canPick ? `HR (${left(upId, 'hr')} left)` : 'HR'], ['hbp', canPick ? `HBP (${left(upId, 'hbp')} left)` : 'HBP']].filter(([k]) => !canPick || left(upId, k) > 0)} />}
        <PlayerPicker key={myPicks} drafting stats={stats} taken={taken} type={type} fits={spotFilter(settings, place, (p) => left(whose, p))} action="Draft" onPick={canPick ? (p) => choose(p, place === 'all' ? placeFor(settings, 'hr', homeSpot(p.pos), (x) => left(upId, x)) : place) : null} queue={ctx.queueReady ? ctx.queue : null} onQueue={myTeam ? toggleIn(ctx) : null} /></>
      : <Board {...{ draft, n, picked, teamOf, stats }} />}
    {pick && <Sheet title={pick.p.name} onClose={() => setPick(null)}>
      <p>{[stats?.players[pick.p.id]?.[1], `${stats?.prior[pick.p.id]?.[pick.type === 'hr' ? 0 : 1] || 0} ${pick.type.toUpperCase()} last season`, stats?.proj?.[pick.p.id] && `projected ${stats.proj[pick.p.id][pick.type === 'hr' ? 0 : 1]}`].filter(Boolean).join(', ')}.</p>
      <Btn kind="primary wide" busy={busy} disabled={pick.at !== draft.current} onClick={async () => { await run(() => db.makePick(league, pick.p, pick.place, pick.at), `${pick.p.name} to ${teamOf[draft.order[pick.at]].name}`); ctx.checkDraft(); setPick(null); setMyPicks((n) => n + 1); }}>{pick.at === draft.current ? `Draft for ${up.name} (${placeName(pick.place)})` : 'That pick was just made'}</Btn>
    </Sheet>}
    {clock && <Sheet title="Draft timer" onClose={() => setClock(null)}><ClockFields f={clock} setF={setClock} /><p class="muted">The team on the clock gets a fresh turn when you save.</p><Btn kind="primary wide" busy={busy} onClick={async () => { if (await run(() => db.setDraft(id, clock), 'Timer saved')) setClock(null); }}>Save timer</Btn></Sheet>}
  </section></Shell>;
}

function Board({ draft, n, picked, teamOf, stats }) {
  const rounds = Math.ceil(draft.order.length / n);
  return <>{Array.from({ length: rounds }, (_, r) => <section key={r}><h3 class="sub">Round {r + 1}</h3><ol class="picks-grid">{draft.order.slice(r * n, r * n + n).map((t, j) => { const i = r * n + j, s = picked.get(i);
    return <li key={i} class={i === draft.current ? 'now' : s ? '' : 'todo'}><Badge team={teamOf[t]} k={s?.auto} /><div class="who"><b>{s ? s.name : i === draft.current ? 'On the clock' : 'Waiting'}</b><small>{teamOf[t]?.name}{s && `, ${placeName(placeOf(s))}${stats?.players[s.playerId]?.[1] ? `, ${stats.players[s.playerId][1]}` : ''}`}</small>{s?.auto && <small class="err">Caught looking</small>}</div></li>; })}</ol></section>)}</>;
}

// Tells you when the clock ran out and somebody was picked for you, even if you were away. Once per pick on each phone.
const names = (l) => (l.length < 2 ? l[0] : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export function CaughtLooking({ ctx }) {
  const { draft, spots, myTeam, id } = ctx, key = `looked:${id}`;
  const [seen, setSeen] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } });
  const fresh = draft?.status !== 'done' || Date.now() - (draft.turnStartedAt?.toMillis?.() || 0) < 864e5;
  const mark = (s) => `${s.pickNo}:${s.playerId}`;
  const missed = fresh && myTeam ? spots.filter((s) => s.auto && s.teamId === myTeam.id && !seen.includes(mark(s))).sort((a, b) => a.pickNo - b.pickNo) : [];
  if (!missed.length) return null;
  const close = () => { const next = [...seen, ...missed.map(mark)]; setSeen(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* it may show again */ } };
  return <Sheet sign title="Caught looking" onClose={close}><Kay big /><h2>Caught looking</h2>
    <p>{missed.length > 1 ? `Time ran out ${missed.length} times` : 'Time ran out'}, so we drafted <b>{names(missed.map((s) => s.name))}</b> for you.</p>
    <Btn kind="primary wide" onClick={close}>Got it</Btn></Sheet>;
}
