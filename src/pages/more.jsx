import { useState } from 'preact/hooks';
import * as db from '../db.js';
import { DONATE_URL } from '../config.js';
import { addDays, history, projected } from '../lib/scoring.js';
import { Badge, Btn, Confirm, Empty, Loading, Seg, Tiles, plural, share, shortDate } from '../ui.jsx';

const go = (p) => { location.hash = p; };

export function More({ ctx }) {
  const rows = [ctx.isCommish && ['commish', 'Commissioner', 'Scoring, rosters, moves and teams'], ['people', 'Invite and members', plural(ctx.members.length, 'person').replace('persons', 'people')], ['rules', 'Rules and moves', 'How this league works'], ['projected', 'Projected finish', 'Where this is heading'], ['history', 'History', 'The race so far'], ctx.draft?.status === 'done' && ['draft', 'Draft results', 'Every pick']].filter(Boolean);
  return <section><h2 class="title">More</h2><ul class="list card flush">{rows.map(([k, t, s]) => <li key={k}><a class="nav-row" href={`#/l/${ctx.id}/${k}`}><span class="who"><b>{t}</b><small>{s}</small></span><span aria-hidden="true">›</span></a></li>)}</ul>
    <ul class="list card flush"><li><a class="nav-row" href="#/alerts"><b>Notifications</b><span aria-hidden="true">›</span></a></li><li><a class="nav-row" href="#/"><b>Switch league</b><span aria-hidden="true">›</span></a></li><li><a class="nav-row" href="#/account"><b>Account</b><span aria-hidden="true">›</span></a></li>
      {DONATE_URL && <li><a class="nav-row" href={DONATE_URL} target="_blank" rel="noopener"><b>Support Dingers Only</b><span aria-hidden="true">↗</span></a></li>}</ul>
    <p class="muted center">Not affiliated with Major League Baseball.</p></section>;
}

export function Projected({ ctx }) {
  if (!ctx.stats) return <Loading />;
  if (!ctx.spots.length) return <Empty title="Nothing to project yet">Check back once the draft is done.</Empty>;
  const rows = projected(ctx.teams, ctx.spots, ctx.stats, ctx.settings, ctx.today);
  return <section><h2 class="title">Projected finish</h2><p class="muted">Points so far, plus the rest of the season at a blend of each player’s preseason projection and this year’s pace. Projections use the last three seasons, minor leagues included, and assume rookies play regularly.</p>
    <ol class="board">{rows.map((r) => <li key={r.team.id} class={ctx.myTeam?.id === r.team.id ? 'mine' : ''}><button type="button" onClick={() => go(`/l/${ctx.id}/team/${r.team.id}`)}><span class="rk">{r.rank}</span><Badge team={r.team} /><span class="who"><b>{r.team.name}</b><small>{r.team.owner}</small></span><Tiles n={r.points} /></button></li>)}</ol></section>;
}

export function History({ ctx }) {
  const { stats, teams, spots, settings, myTeam, today } = ctx;
  const [span, setSpan] = useState('season');
  const [pick, setPick] = useState(null);
  const [at, setAt] = useState(null);
  if (!stats) return <Loading />;
  const start = settings.startDate > stats.seasonStart ? settings.startDate : stats.seasonStart;
  const end = today < stats.seasonEnd ? today : stats.seasonEnd;
  if (!spots.length || end <= start) return <Empty title="No history yet">The race starts on Opening Day, once your teams are drafted.</Empty>;
  const all = history(teams, spots, stats, settings, start, end);
  const cut = span === 'season' ? 0 : Math.max(0, all.days.length - Number(span) - 1);
  const days = all.days.slice(cut), series = all.series.map((s) => ({ ...s, values: s.values.slice(cut) }));
  const i = at === null || at >= days.length ? days.length - 1 : at;
  const order = [...series].sort((a, b) => b.values[i] - a.values[i]);
  const me = myTeam?.id, rival = pick && pick !== me ? pick : [...series].sort((a, b) => b.values.at(-1) - a.values.at(-1)).find((s) => s.team.id !== me)?.team.id;
  const flat = series.flatMap((s) => s.values), lo = Math.min(...flat), hi = Math.max(...flat, lo + 1);
  const W = 360, H = 220, P = { l: 30, r: 10, t: 10, b: 22 };
  const x = (k) => P.l + (k / (days.length - 1)) * (W - P.l - P.r), y = (v) => H - P.b - ((v - lo) / (hi - lo)) * (H - P.t - P.b);
  const path = (v) => v.map((n, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)} ${y(n).toFixed(1)}`).join('');
  const kind = (id) => (id === me ? 'me' : id === rival ? 'rival' : 'rest');
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => (hi - lo) / s <= 5) || 1000, ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  const move = (e) => { const b = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - b.left) / b.width) * W; setAt(Math.max(0, Math.min(days.length - 1, Math.round(((px - P.l) / (W - P.l - P.r)) * (days.length - 1))))); };
  const keys = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); setAt(Math.max(0, Math.min(days.length - 1, i + d))); } };
  return <section><h2 class="title">History</h2>
    <Seg label="Range" value={span} onChange={(v) => { setSpan(v); setAt(null); }} options={[['7', '7 days'], ['30', '30 days'], ['season', 'Season']]} />
    <div class="card chart"><svg viewBox={`0 0 ${W} ${H}`} role="img" tabIndex={0} aria-label="Points by day. The table below has the values for the chosen day." onPointerMove={move} onPointerDown={move} onKeyDown={keys}>
      {ticks.map((v) => <g key={v}><line class="grid" x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} /><text x={P.l - 5} y={y(v) + 3} text-anchor="end">{v}</text></g>)}
      <text x={P.l} y={H - 6}>{shortDate(days[0])}</text><text x={W - P.r} y={H - 6} text-anchor="end">{shortDate(days.at(-1))}</text>
      <line class="cross" x1={x(i)} x2={x(i)} y1={P.t} y2={H - P.b} />
      {['rest', 'rival', 'me'].map((k) => series.filter((s) => kind(s.team.id) === k).map((s) => <path key={s.team.id} class={k} d={path(s.values)} />))}
      {series.filter((s) => kind(s.team.id) !== 'rest').map((s) => <circle key={s.team.id} class={kind(s.team.id)} cx={x(i)} cy={y(s.values[i])} r="4.5" />)}
    </svg></div>
    <h3 class="sub">{shortDate(days[i])}</h3><p class="muted">Slide along the chart to change the day. Tap a team to compare it with yours.</p>
    <ol class="list card flush">{order.map((s) => <li key={s.team.id}><button type="button" class="prow tap" aria-pressed={s.team.id === rival} onClick={() => setPick(s.team.id)}><i class={'key ' + kind(s.team.id)} /><span class="who"><b>{s.team.name}</b></span><span class="num">{s.values[i]}</span></button></li>)}</ol>
  </section>;
}

export function MoveLog({ ctx, onUndo }) {
  const list = [...ctx.moves].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));
  if (!list.length) return <p class="muted">No moves yet.</p>;
  return <ul class="list card flush">{list.map((m) => <li key={m.id} class="prow"><Badge team={ctx.teamOf[m.teamId]} size="sm" /><div class="who"><b>{m.in.name} in, {m.out.name} out</b><small>{ctx.teamOf[m.teamId]?.name} · {shortDate(m.date)} · {m.type.toUpperCase()}</small></div>{onUndo && <Btn kind="mini" aria-label={`Undo ${m.in.name} for ${m.out.name}`} onClick={() => onUndo(m)}>Undo</Btn>}</li>)}</ul>;
}

export function Rules({ ctx }) {
  const s = ctx.settings;
  const facts = [['Home run', plural(s.hrPts, 'pt')], ['Hit by pitch', plural(s.hbpPts, 'pt')], ['HR players', s.hrSlots], ['HBP players', s.hbpSlots], ['Moves per team', s.maxMoves], s.moveDeadline && ['Move deadline', shortDate(s.moveDeadline)], s.startDate && ['Counting from', shortDate(s.startDate)], ['Losing spots', [s.loseSecond && '2nd', s.loseLast && 'last'].filter(Boolean).join(' and ') || 'none']].filter(Boolean);
  return <section><h2 class="title">Rules</h2><dl class="facts card">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {ctx.league.rulesText && <div class="card prose">{ctx.league.rulesText}</div>}
    <h3 class="sub">Moves</h3><MoveLog ctx={ctx} /><p class="muted">Want to make a move? Your commissioner enters it.</p></section>;
}

export function People({ ctx }) {
  const [out, setOut] = useState(null);
  const url = `${location.origin}/#/join/${ctx.league.inviteCode}`;
  const me = ctx.user.uid;
  return <section><h2 class="title">Invite friends</h2><div class="card"><p class="code">{ctx.league.inviteCode}</p><p class="muted">Anyone with this code or link can join.</p><Btn kind="gold wide" onClick={() => share(`Join ${ctx.league.name} on Dingers Only`, url)}>Share invite link</Btn></div>
    <h3 class="sub">Members</h3><ul class="list card flush">{ctx.members.map((m) => { const boss = m.id === ctx.league.ownerUid; return <li key={m.id} class="prow"><Badge team={ctx.teamOf[m.teamId]} size="sm" /><div class="who"><b>{m.name}</b><small>{[ctx.teamOf[m.teamId]?.name || 'No team yet', boss && 'Commissioner'].filter(Boolean).join(' · ')}</small></div>
      {!boss && (ctx.isCommish || m.id === me) && <Btn kind="mini" onClick={() => setOut(m)}>{m.id === me ? 'Leave' : 'Remove'}</Btn>}</li>; })}</ul>
    {out && <Confirm danger title={out.id === me ? 'Leave this league?' : `Remove ${out.name}?`} action={out.id === me ? 'Leave' : 'Remove'} text="The team and its players stay, so someone else can take it over." onClose={() => setOut(null)} onYes={async () => { if (out.id === me) go('/'); await db.leaveLeague(ctx.id, out.id); }} />}
  </section>;
}
