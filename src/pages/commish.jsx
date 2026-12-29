import { useState } from 'preact/hooks';
import * as db from '../db.js';
import { Badge, Btn, Icon, Confirm, Empty, Field, PlayerPicker, Seg, Sheet, Shell, Top, plural, shortDate, useSave } from '../ui.jsx';
import { losingPlaces, ordinal, rosterOrder } from '../lib/scoring.js';
import { FULL, SPOTS, lineupSize, placeName, placeOf, places, plays, roomFor, typeOf } from '../lib/lineup.js';
import { MoveLog } from './more.jsx';

export function Commish({ ctx, arg, sub }) {
  const [tab, setTab] = useState(arg === 'moves' ? 'moves' : 'settings');
  const wrap = (x, tabs) => <Shell plain ctx={ctx} tabs={tabs} top={<Top title="Commissioner" sub={ctx.league.name} back />}>{x}</Shell>;
  if (!ctx.isCommish) return wrap(<Empty title="Commissioner only">Ask your commissioner to make league changes.</Empty>);
  return wrap(<>
    {/* Settings stays loaded, so half-typed changes survive a look at another tab. */}
    <section hidden={tab !== 'settings'}><Settings ctx={ctx} /></section>
    {tab !== 'settings' && <section>{tab === 'teams' ? <Teams ctx={ctx} /> : tab === 'moves' ? <Moves ctx={ctx} teamId={sub} /> : <Danger ctx={ctx} />}</section>}
  </>, <Seg under label="Section" value={tab} onChange={setTab} options={[['settings', 'Settings'], ['teams', 'Teams'], ['moves', 'Make moves'], ['league', 'Reset or delete']]} />);
}

const sortSpots = (l) => (l ? Object.fromEntries(SPOTS.map((p) => [p, Number(l[p]) || 0])) : null);

function Settings({ ctx }) {
  const { league, settings, draft, spots } = ctx;
  const [f, setF] = useState({ ...settings, losePlaces: losingPlaces(settings), name: league.name, rulesText: league.rulesText || '' });
  const [ask, setAsk] = useState(false);
  const [busy, run] = useSave();
  const num = (k, max, step = 1) => ({ type: 'number', inputmode: step < 1 ? 'decimal' : 'numeric', required: true, min: 0, max, step, value: f[k], onInput: (e) => setF({ ...f, [k]: e.target.value }) });
  const save = async () => {
    const { name, rulesText, ...s } = f;
    for (const k of ['hrPts', 'hbpPts', 'hrSlots', 'hbpSlots', 'maxMoves']) s[k] = Number(s[k]);
    // The HR total still drives the number of draft rounds.
    s.lineup = sortSpots(s.lineup);
    if (s.lineup) s.hrSlots = lineupSize(s.lineup);
    delete s.loseSecond;
    s.moveDeadline ||= null; s.startDate ||= null;
    await db.saveLeague(league, { name: name.trim(), rulesText: rulesText.trim(), settings: s });
  };
  const slots = JSON.stringify(sortSpots(f.lineup)) !== JSON.stringify(sortSpots(settings.lineup)) || Number(f.hrSlots) !== settings.hrSlots || Number(f.hbpSlots) !== settings.hbpSlots;
  const running = draft?.status === 'active' || draft?.status === 'paused';
  const submit = (e) => { e.preventDefault(); if (spots.length) setAsk(true); else run(save, 'Settings saved'); };
  return <form onSubmit={submit}>
    <div class="card"><Field label="League name"><input required maxLength={40} value={f.name} onInput={(e) => setF({ ...f, name: e.target.value })} /></Field></div>
    <div class="card"><h3>Scoring</h3><div class="two"><Field label="Points per HR"><input {...num('hrPts', 100, 0.25)} /></Field><Field label="Points per HBP"><input {...num('hbpPts', 100, 0.25)} /></Field></div>
      <Field label="Start counting on" hint="Leave blank to count from Opening Day."><input type="date" value={f.startDate || ''} onInput={(e) => setF({ ...f, startDate: e.target.value })} /></Field></div>
    <div class="card"><h3>Rosters</h3>
      <Seg label="Roster style" value={f.lineup ? 'full' : 'any'} disabled={running || spots.length > 0} onChange={(v) => setF({ ...f, lineup: v === 'full' ? { ...FULL } : null, hrSlots: v === 'full' ? f.hrSlots : settings.lineup ? 7 : f.hrSlots })} options={[['any', 'Any position'], ['full', 'Full lineup']]} />
      <p class="muted">{f.lineup ? 'Each spot needs someone who plays that position in MLB. Pitchers are left out, and DH and HBP can be any hitter.' : 'Draft anyone, whatever position they play.'}{spots.length > 0 && !running && ' To switch styles, reset the draft first.'}</p>
      {f.lineup ? <><div class="four">{SPOTS.map((p) => <Field key={p} label={p}><input type="number" inputmode="numeric" required min="0" max="5" value={f.lineup[p] ?? 0} disabled={running} onInput={(e) => setF({ ...f, lineup: { ...f.lineup, [p]: e.target.value } })} /></Field>)}<Field label="HBP"><input {...num('hbpSlots', 10)} disabled={running} /></Field></div>
        <p class="muted">{plural(lineupSize(f.lineup) + (Number(f.hbpSlots) || 0), 'round')}.</p></>
      : <div class="two"><Field label="HR players"><input {...num('hrSlots', 15)} disabled={running} /></Field><Field label="HBP players"><input {...num('hbpSlots', 10)} disabled={running} /></Field></div>}{running && <p class="muted">Roster size is locked while the draft is running.</p>}</div>
    <div class="card"><h3>Moves</h3><div class="two"><Field label="Moves per team"><input {...num('maxMoves', 99)} /></Field><Field label="Deadline"><input type="date" value={f.moveDeadline || ''} onInput={(e) => setF({ ...f, moveDeadline: e.target.value })} /></Field></div></div>
    <div class="card"><h3>Who loses?</h3><p class="muted">Check every place that loses. Last place stays last if you add or remove teams.</p>
      <div class="places">{ctx.teams.slice(1).map((_, i) => i + 1).map((n) => <label key={n} class="check"><input type="checkbox" checked={f.losePlaces.includes(n)} onChange={(e) => setF({ ...f, losePlaces: e.target.checked ? [...f.losePlaces, n].sort((a, b) => a - b) : f.losePlaces.filter((x) => x !== n) })} />{ordinal(n)}</label>)}
        <label class="check"><input type="checkbox" checked={f.loseLast} onChange={(e) => setF({ ...f, loseLast: e.target.checked })} />{ordinal(ctx.teams.length)} (last)</label></div>
      <Field label="Rules and punishments" hint="Everyone in the league can read this. The checkboxes don’t change this text, so update it to match."><textarea rows={8} maxLength={4000} value={f.rulesText} onInput={(e) => setF({ ...f, rulesText: e.target.value })} /></Field></div>
    <button class="btn primary wide" disabled={busy}>Save settings</button>
    {ask && <Confirm title="Change a league in progress?" action="Save changes" onClose={() => setAsk(false)} onYes={save} text={`Scores update for everyone right away, all the way back to the start of the season.${slots ? ' New roster spots stay empty until you fill them, and shrinking rosters doesn’t remove anyone, so check each team under Teams.' : ''}`} />}
  </form>;
}

function Teams({ ctx }) {
  const [open, setOpen] = useState(null);
  const [busy, run] = useSave();
  const running = ['active', 'paused'].includes(ctx.draft?.status);
  return <><p class="muted">Tap a team to change its owner, players or score.</p><ul class="list card flush">{ctx.teams.map((t) => <li key={t.id}><button type="button" class="prow tap" onClick={() => setOpen(t.id)}><Badge team={t} /><span class="who"><b>{t.name}</b><small>{t.owner || 'No owner yet'}</small></span><Icon name="go" /></button></li>)}</ul>
    <Btn kind="wide" busy={busy} disabled={ctx.teams.length >= 20 || running} onClick={() => run(() => db.addTeam(ctx.id, ctx.teams), 'Team added')}>Add a team</Btn>
    {open && ctx.teamOf[open] && <EditTeam ctx={ctx} team={ctx.teamOf[open]} locked={running} onClose={() => setOpen(null)} />}</>;
}

function EditTeam({ ctx, team, locked, onClose }) {
  const [name, setName] = useState(team.name);
  const [adj, setAdj] = useState(String(team.adjustment || 0));
  const [note, setNote] = useState(team.adjustNote || '');
  const [add, setAdd] = useState(null);
  const [ask, setAsk] = useState(null);
  const [busy, run] = useSave();
  const order = [...SPOTS, 'hr', 'hbp'], open = (p) => roomFor(ctx.settings, p) - ctx.spots.filter((s) => s.teamId === team.id && !s.droppedOn && placeOf(s) === p).length;
  const mine = rosterOrder(ctx.spots.filter((s) => s.teamId === team.id), ctx.moves).sort((a, b) => order.indexOf(placeOf(a)) - order.indexOf(placeOf(b)));
  if (add) return <Sheet title={ctx.settings.lineup ? `Add a player at ${placeName(add)}` : `Add ${add === 'hr' ? 'an HR' : 'an HBP'} player`} onClose={() => setAdd(null)}><p class="muted">Counts from the start of the season. To swap a player partway through, use Make moves.</p><PlayerPicker stats={ctx.stats} taken={ctx.taken} type={typeOf(add)} fits={ctx.settings.lineup && ((pos) => plays(pos, add))} override={!!ctx.settings.lineup} onPick={(p) => run(() => db.rosterAdd(ctx.id, p, team.id, add), `${p.name} added`).then((ok) => ok && setAdd(null))} /></Sheet>;
  if (ask) return <Confirm {...ask} danger onClose={() => setAsk(null)} />;
  return <Sheet title={team.name} onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); run(() => db.saveTeam(ctx.id, team.id, { name: name.trim(), adjustment: Number(adj) || 0, adjustNote: note.trim() }), 'Team saved'); }}>
      <Field label="Team name"><input required maxLength={30} value={name} onInput={(e) => setName(e.target.value)} /></Field>
      <div class="two"><Field label="Score adjustment"><input type="number" step="0.25" value={adj} onInput={(e) => setAdj(e.target.value)} /></Field><Field label="Reason"><input maxLength={60} value={note} onInput={(e) => setNote(e.target.value)} /></Field></div>
      <p class="muted">Adds to or subtracts from the team’s total. Everyone can see it.</p><button class="btn primary" disabled={busy || !name.trim()}>Save team</button></form>
    <Field label="Owner" hint="Saves as soon as you choose."><select value={team.ownerUid || ''} disabled={busy} onChange={(e) => { const m = ctx.members.find((x) => x.id === e.target.value); run(() => db.assignTeam(ctx.id, ctx.teams, team, m), 'Owner changed'); }}><option value="">No owner</option>{ctx.members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.teamId && m.teamId !== team.id ? ` (has ${ctx.teamOf[m.teamId]?.name})` : ''}</option>)}</select></Field>
    <h3 class="sub">Players</h3>{locked ? <p class="muted">Rosters are locked while the draft is running. Use Undo in the draft instead.</p> : <>
      <ul class="list">{mine.map((s) => <li key={s.id} class={'prow' + (s.droppedOn ? ' dropped' : '')}><div class="who"><b>{s.name}</b><small>{placeName(placeOf(s))}{s.droppedOn && `, dropped ${shortDate(s.droppedOn)}`}</small></div>{!s.droppedOn && !s.addedOn && <Btn kind="mini" aria-label={`Delete ${s.name}`} onClick={() => setAsk({ title: `Delete ${s.name}?`, action: 'Delete', text: `This erases every point ${s.name} earned for ${team.name}. To keep the points and swap in someone new, use Moves.`, onYes: () => db.rosterRemove(ctx.id, s.id) })}>Delete</Btn>}</li>)}</ul>
      {ctx.settings.lineup ? (places(ctx.settings).some((p) => open(p) > 0) ? <div class="row-btns">{places(ctx.settings).filter((p) => open(p) > 0).map((p) => <Btn key={p} onClick={() => setAdd(p)}>Add {placeName(p)}</Btn>)}</div> : <p class="muted">Every spot is filled.</p>)
        : <div class="row-btns"><Btn onClick={() => setAdd('hr')}>Add HR player</Btn><Btn onClick={() => setAdd('hbp')}>Add HBP player</Btn></div>}
      <Btn kind="wide quiet-danger" disabled={ctx.teams.length <= 2} onClick={() => setAsk({ title: `Delete ${team.name}?`, action: 'Delete team', text: 'This deletes the team, its players and its moves. It can’t be undone.', onYes: async () => { await db.removeTeam(ctx.id, team, ctx.spots, ctx.moves); onClose(); } })}>Delete this team</Btn></>}
  </Sheet>;
}

function Moves({ ctx, teamId = '' }) {
  const { teams, spots, settings, moves, today, stats, id } = ctx;
  const [f, setF] = useState({ team: teamId, out: '', date: stats && today > stats.seasonEnd ? stats.seasonEnd : today });
  const [undo, setUndo] = useState(null);
  const [pick, setPick] = useState(null);
  const team = ctx.teamOf[f.team], mine = spots.filter((s) => s.teamId === f.team && !s.droppedOn), out = mine.find((s) => s.id === f.out);
  const used = moves.filter((m) => m.teamId === f.team).length;
  const warn = [team && used >= settings.maxMoves && `${team.name} has used all ${settings.maxMoves} of its moves.`, settings.moveDeadline && f.date > settings.moveDeadline && `This is after the ${shortDate(settings.moveDeadline)} deadline.`].filter(Boolean).join(' ');
  if (ctx.draft?.status !== 'done' && !spots.length) return <Empty title="No calls to the bullpen">Moves open once your teams have players.</Empty>;
  return <><div class="card"><h3>Make a move</h3>
    <Field label="Team"><select value={f.team} onChange={(e) => setF({ ...f, team: e.target.value, out: '' })}><option value="">Choose a team</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
    <Field label="Dropping"><select value={f.out} disabled={!team} onChange={(e) => setF({ ...f, out: e.target.value })}><option value="">Choose a player</option>{mine.map((s) => <option key={s.id} value={s.id}>{s.name} ({placeName(placeOf(s))})</option>)}</select></Field>
    <Field label="Takes effect" hint="The new player counts from this day’s games on. The dropped player counts through the day before."><input type="date" required value={f.date} onInput={(e) => setF({ ...f, date: e.target.value })} /></Field>
    {warn && <p class="note">{warn} You can still make it.</p>}</div>
    {out && f.date && <><h3 class="sub">Who’s coming in?</h3><PlayerPicker stats={stats} key={out.id} taken={ctx.taken} type={out.type} fits={settings.lineup && ((pos) => plays(pos, placeOf(out)))} override={!!settings.lineup} onPick={setPick} /></>}
    <h3 class="sub">Past moves</h3><MoveLog ctx={ctx} onUndo={setUndo} />
    {pick && out && <Confirm title="Make this move?" action="Make the move" onClose={() => setPick(null)} text={`${team.name} drops ${out.name} and adds ${pick.name}, starting ${shortDate(f.date)}. ${out.name}’s points stay with the team.`} onYes={async () => { await db.makeMove(id, { team, out, player: pick, date: f.date }); setF({ ...f, out: '' }); }} />}
    {undo && <Confirm title="Undo this move?" action="Undo move" onClose={() => setUndo(null)} text={`${undo.out.name} comes back as if the drop never happened, and ${undo.in.name} is removed.`} onYes={() => db.undoMove(id, undo)} />}</>;
}

function Danger({ ctx }) {
  const { league, members, user, spots, moves, id } = ctx;
  const [to, setTo] = useState('');
  const [ask, setAsk] = useState(null);
  const heir = members.find((m) => m.id === to);
  return <>
    <div class="card"><h3>Invite code</h3><p>Current code: <b>{league.inviteCode}</b></p><Btn onClick={() => setAsk({ title: 'Reset the invite code?', action: 'Reset code', text: 'The old link stops working. People already in the league aren’t affected.', onYes: () => db.resetInvite(league) })}>Get a new code</Btn></div>
    <div class="card"><h3>Hand over the league</h3><Field label="New commissioner"><select value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose a member</option>{members.filter((m) => m.id !== user.uid).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field><Btn disabled={!heir} onClick={() => setAsk({ title: `Make ${heir.name} commissioner?`, action: 'Hand it over', text: 'They get full control and you lose it. Only they can hand it back.', onYes: () => db.saveLeague(league, { ownerUid: heir.id }) })}>Hand over</Btn></div>
    <div class="card"><h3>Start over</h3><p class="muted">Clears every roster, pick and move. Teams and members stay.</p><Btn kind="quiet-danger" onClick={() => setAsk({ danger: true, title: 'Clear the draft and all rosters?', action: 'Clear everything', text: 'Every pick and move is deleted and scores go back to zero. This can’t be undone.', onYes: () => db.resetDraft(id, spots, moves) })}>Reset the draft</Btn></div>
    <div class="card"><h3>Delete league</h3><p class="muted">Removes it for everyone, for good.</p><Btn kind="quiet-danger" onClick={() => setAsk({ danger: true, title: `Delete ${league.name}?`, action: 'Delete league', text: 'All teams, picks and moves are gone for everyone. This can’t be undone.', onYes: async () => { location.hash = '/'; await db.deleteLeague(league); } })}>Delete this league</Btn></div>
    {ask && <Confirm {...ask} onClose={() => setAsk(null)} />}</>;
}
