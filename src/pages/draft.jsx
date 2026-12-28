import { useState } from 'preact/hooks';
import * as db from '../db.js';
import { Badge, Btn, Confirm, Empty, PlayerPicker, Seg, Sheet, plural, useSave } from '../ui.jsx';

export function Draft({ ctx }) {
  const { draft, league, isCommish } = ctx;
  if (!draft || draft.status === 'setup') return isCommish ? <Setup ctx={ctx} /> : <Empty title="The draft hasn’t started">Your commissioner sets the order and starts it. This page updates by itself, so keep it open on draft day.</Empty>;
  return <Room ctx={ctx} key={league.id} />;
}

function Setup({ ctx }) {
  const { teams, settings, id, league, spots } = ctx;
  const [ids, setIds] = useState(teams.map((t) => t.id));
  const [format, setFormat] = useState('snake');
  const [ask, setAsk] = useState(false);
  const live = [...ids.filter((x) => ctx.teamOf[x]), ...teams.map((t) => t.id).filter((x) => !ids.includes(x))];
  const swap = (i, j) => { const n = [...live]; [n[i], n[j]] = [n[j], n[i]]; setIds(n); };
  const shuffle = () => { const n = [...live]; for (let i = n.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [n[i], n[j]] = [n[j], n[i]]; } setIds(n); };
  const rounds = Number(settings.hrSlots) + Number(settings.hbpSlots), open = teams.filter((t) => !t.ownerUid).length;
  return <section><h2 class="title">Set up the draft</h2>
    <p class="muted">{plural(rounds, 'round')}: {settings.hrSlots} HR and {settings.hbpSlots} HBP per team. Change that under Commissioner before you start.</p>
    <Seg label="Draft format" value={format} onChange={setFormat} options={[['snake', 'Snake'], ['straight', 'Same order']]} />
    <div class="head"><h3 class="sub">Draft order</h3><Btn kind="mini" onClick={shuffle}>Shuffle</Btn></div>
    <ol class="list card flush">{live.map((t, i) => <li key={t} class="prow"><span class="rk">{i + 1}</span><Badge team={ctx.teamOf[t]} size="sm" /><div class="who"><b>{ctx.teamOf[t].name}</b><small>{ctx.teamOf[t].owner || 'No owner yet'}</small></div>
      <Btn kind="mini" aria-label={`Move ${ctx.teamOf[t].name} up`} disabled={!i} onClick={() => swap(i, i - 1)}>↑</Btn><Btn kind="mini" aria-label={`Move ${ctx.teamOf[t].name} down`} disabled={i === live.length - 1} onClick={() => swap(i, i + 1)}>↓</Btn></li>)}</ol>
    {spots.length > 0 && <p class="note">Rosters already have players. Clear them under Commissioner before drafting.</p>}
    <Btn kind="gold wide" disabled={!!spots.length || rounds < 1} onClick={() => setAsk(true)}>Start the draft</Btn>
    {ask && <Confirm title="Start the draft?" action="Start" onClose={() => setAsk(false)} onYes={() => db.startDraft(league, live, format)}
      text={`${ctx.teamOf[live[0]].name} picks first.${open ? ` ${plural(open, 'team')} ${open === 1 ? 'has' : 'have'} no owner, so you’ll pick for ${open === 1 ? 'it' : 'them'}.` : ''}`} />}
  </section>;
}

function Room({ ctx }) {
  const { draft, league, settings, teamOf, spots, myTeam, isCommish, stats, taken, id } = ctx;
  const [view, setView] = useState('pick');
  const [want, setWant] = useState('hr');
  const [pick, setPick] = useState(null);
  const [busy, run] = useSave();
  const done = draft.status === 'done', upId = draft.order[draft.current], up = teamOf[upId];
  const myTurn = !done && draft.status === 'active' && up && up.id === myTeam?.id;
  const left = (t, type) => settings[type + 'Slots'] - (draft.counts[`${t}_${type}`] || 0);
  const type = done || left(upId, want) > 0 ? want : want === 'hr' ? 'hbp' : 'hr';
  const n = new Set(draft.order).size, picked = new Map(spots.filter((s) => s.pickNo !== null).map((s) => [s.pickNo, s]));
  const nextMine = myTeam ? draft.order.findIndex((t, i) => i >= draft.current && t === myTeam.id) - draft.current : -1;
  const canPick = draft.status === 'active' && (myTurn || isCommish);
  return <section>
    <div class={'clock' + (myTurn ? ' me' : '')} aria-live="polite">{done ? <><h2>Draft complete</h2><p>{draft.order.length} picks are in. Good luck.</p></> : <>
      <small>Round {Math.floor(draft.current / n) + 1}, pick {(draft.current % n) + 1}{draft.status === 'paused' && ' · Paused'}</small>
      <h2>{up && <Badge team={up} />} {myTurn ? 'You’re up' : `${up?.name || 'A removed team'} is up`}</h2>
      <p>{myTurn ? `Pick a player. ${left(upId, 'hr')} HR and ${left(upId, 'hbp')} HBP to go.` : nextMine > 0 ? `You pick in ${nextMine}.` : isCommish ? `You can pick for ${up?.owner || 'them'}.` : 'Watching live.'}</p></>}</div>
    {isCommish && <div class="row-btns tight">{!done && <Btn kind="mini" busy={busy} onClick={() => run(() => db.setDraft(id, { status: draft.status === 'paused' ? 'active' : 'paused' }))}>{draft.status === 'paused' ? 'Resume' : 'Pause'}</Btn>}
      <Btn kind="mini" busy={busy} disabled={!draft.current || ctx.moves.length > 0} onClick={() => run(() => db.undoPick(id, spots), 'Last pick undone')}>Undo last pick</Btn></div>}
    {!done && <Seg label="View" value={view} onChange={setView} options={[['pick', 'Available'], ['board', 'Board']]} />}
    {!done && view === 'pick' ? <><Seg label="Position" value={type} onChange={setWant} options={[['hr', `HR (${left(upId, 'hr')} left)`], ['hbp', `HBP (${left(upId, 'hbp')} left)`]].filter(([k]) => left(upId, k) > 0)} />
      <PlayerPicker stats={stats} taken={taken} type={type} action="Pick" onPick={(p) => canPick ? setPick({ p, type, at: draft.current }) : setPick({ p, type, wait: true })} /></>
      : <Board {...{ draft, n, picked, teamOf, stats }} />}
    {pick && <Sheet title={pick.p.name} onClose={() => setPick(null)}>
      <p>{pick.p.last} {pick.type.toUpperCase()} last season{pick.p.mlb && `, ${pick.p.mlb}`}.</p>
      {pick.wait ? <p class="note">{draft.status === 'paused' ? 'The draft is paused.' : 'It isn’t your turn yet.'}</p>
        : <Btn kind="gold wide" busy={busy} disabled={pick.at !== draft.current} onClick={async () => { await run(() => db.makePick(league, pick.p, pick.type, pick.at), `${pick.p.name} to ${teamOf[draft.order[pick.at]].name}`); setPick(null); }}>{pick.at === draft.current ? `Draft for ${up.name} (${pick.type.toUpperCase()})` : 'That pick was just made'}</Btn>}
    </Sheet>}
  </section>;
}

function Board({ draft, n, picked, teamOf, stats }) {
  const rounds = Math.ceil(draft.order.length / n);
  return <div>{Array.from({ length: rounds }, (_, r) => <div key={r}><h3 class="sub">Round {r + 1}</h3><ol class="picks-grid">{draft.order.slice(r * n, r * n + n).map((t, j) => { const i = r * n + j, s = picked.get(i);
    return <li key={i} class={i === draft.current ? 'now' : s ? '' : 'todo'}><Badge team={teamOf[t]} size="sm" /><div class="who"><b>{s ? s.name : i === draft.current ? 'On the clock' : 'Waiting'}</b><small>{teamOf[t]?.name}{s && ` · ${s.type.toUpperCase()}${stats?.players[s.playerId]?.[1] ? ` · ${stats.players[s.playerId][1]}` : ''}`}</small></div></li>; })}</ol></div>)}</div>;
}
