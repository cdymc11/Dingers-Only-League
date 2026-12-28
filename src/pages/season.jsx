import { useState } from 'preact/hooks';
import * as db from '../db.js';
import { addDays, countBetween, spotPoints, standings, rank } from '../lib/scoring.js';
import { Badge, Btn, Empty, Field, Loading, Seg, Sheet, Tiles, plural, shortDate, useSave } from '../ui.jsx';

const go = (p) => { location.hash = p; };

export function Standings({ ctx }) {
  const { teams, spots, stats, settings, draft, id, isCommish } = ctx;
  const begin = !spots.length;
  if (!stats && !begin) return <Loading text="Counting dingers" />;
  const rows = standings(teams, spots, stats, settings);
  const open = teams.filter((t) => !t.ownerUid).length;
  return <section>
    {begin && <div class="card callout"><h2>{draft?.status === 'active' ? 'The draft is on' : 'Draft day is next'}</h2>
      <p>{open ? `${plural(open, 'team')} still ${open === 1 ? 'needs' : 'need'} an owner.` : 'Every team has an owner.'}</p>
      <div class="row-btns"><Btn kind="gold" onClick={() => go(`/l/${id}/draft`)}>{draft?.status === 'active' ? 'Go to the draft' : 'See the draft'}</Btn><Btn onClick={() => go(`/l/${id}/people`)}>Invite friends</Btn></div>
      {isCommish && <p class="muted">Set your scoring and rosters under More, then Commissioner.</p>}</div>}
    <ol class="board">{rows.map((r) => <li key={r.team.id} class={ctx.myTeam?.id === r.team.id ? 'mine' : ''}><button type="button" onClick={() => go(`/l/${id}/team/${r.team.id}`)}>
      <span class="rk">{r.rank}</span><Badge team={r.team} /><span class="who"><b>{r.team.name}</b><small>{r.team.owner || 'No owner yet'}{!begin && ` · ${r.hr} HR · ${r.hbp} HBP`}</small>
        {r.status && <em class={r.status}>{r.status === 'win' ? 'In first' : 'Losing spot'}</em>}</span><Tiles n={r.points} /></button></li>)}</ol>
    {stats?.lastDay && <p class="muted center">Counted through {shortDate(stats.lastDay > ctx.today ? ctx.today : ctx.games[ctx.today] ? ctx.today : stats.lastDay)}</p>}
  </section>;
}

export function Players({ ctx }) {
  const [type, setType] = useState('hr');
  const [scope, setScope] = useState('league');
  const { stats, spots, settings, teamOf } = ctx;
  if (!stats) return <Loading text="Loading players" />;
  const i = type === 'hr' ? 1 : 2, holder = new Map(spots.filter((s) => !s.droppedOn).map((s) => [s.playerId, s]));
  let rows;
  if (scope === 'league') rows = spots.filter((s) => s.type === type).map((s) => ({ key: s.id, id: s.playerId, name: s.name, spot: s, team: { name: s.name }, fantasy: teamOf[s.teamId], n: spotPoints(s, stats, settings) }));
  else rows = Object.entries(stats.events).map(([id, ev]) => { const s = holder.get(Number(id)), name = stats.players[id]?.[0] || s?.name || 'Unknown player'; return { key: id, id: Number(id), name, team: { name }, fantasy: s && teamOf[s.teamId], n: ev.reduce((a, e) => a + e[i], 0) }; }).filter((r) => r.n);
  rows = rank(rows, 'n').slice(0, 100);
  return <section><h2 class="title">Players</h2>
    <div class="filters"><Seg label="Stat" value={type} onChange={setType} options={[['hr', 'HR'], ['hbp', 'HBP']]} /><Seg label="Who" value={scope} onChange={setScope} options={[['league', 'Our league'], ['mlb', 'All MLB']]} /></div>
    {rows.length ? <ol class="list card flush">{rows.map((r) => <li key={r.key}><button type="button" class={'prow tap' + (r.spot?.droppedOn ? ' dropped' : '')} onClick={() => ctx.openPlayer({ playerId: r.id, name: r.name, spot: r.spot })}>
      <span class="rk">{r.rank}</span><span class="who"><b>{r.name}</b><small>{[stats.players[r.id]?.[1], r.fantasy?.name || 'Not drafted', r.spot?.droppedOn && 'dropped'].filter(Boolean).join(' · ')}</small></span>{r.fantasy && <Badge team={r.fantasy} size="sm" />}<Tiles small n={r.n} /></button></li>)}</ol>
      : <Empty title={scope === 'league' ? 'Nobody drafted yet' : 'No games yet'}>{scope === 'league' ? 'Players show up here once the draft starts.' : 'Leaders show up after Opening Day.'}</Empty>}
  </section>;
}

export function Recent({ ctx }) {
  const { stats, settings, teams, spots, today, games, league } = ctx;
  const past = stats && today > stats.seasonEnd;
  const [span, setSpan] = useState('today');
  if (!stats) return <Loading text="Loading recent games" />;
  if (today < stats.seasonStart) return <Empty title="No games yet">The {league.season} season starts {shortDate(stats.seasonStart)}.</Empty>;
  const end = past ? stats.seasonEnd : today;
  const dow = new Date(end + 'T12:00:00Z').getUTCDay();
  const range = { today: [end, end], yesterday: [addDays(end, -1), addDays(end, -1)], week: [addDays(end, -((dow + 6) % 7)), end] }[span];
  const inPlay = (s) => ({ ...s, pts: spotPoints(s, stats, settings, { since: range[0], through: range[1] }) });
  const all = spots.map(inPlay).filter((s) => s.pts);
  const rows = teams.map((team) => { const hits = all.filter((s) => s.teamId === team.id).sort((a, b) => b.pts - a.pts); return { team, hits, points: Math.round(hits.reduce((n, s) => n + s.pts, 0) * 100) / 100 }; }).sort((a, b) => b.points - a.points);
  const day = games[range[0]];
  const owner = new Map(spots.filter((s) => !s.droppedOn).map((s) => [s.playerId, s]));
  return <section><h2 class="title">Recent</h2>
    <Seg label="When" value={span} onChange={setSpan} options={[['today', past ? 'Last day' : 'Today'], ['yesterday', past ? 'Day before' : 'Yesterday'], ['week', past ? 'Last week' : 'This week']]} />
    <p class="muted">{range[0] === range[1] ? shortDate(range[0]) : `${shortDate(range[0])} to ${shortDate(range[1])}`}</p>
    {spots.length > 0 && (all.length ? <ul class="card flush list">{rows.map((r) => <li key={r.team.id} class="recent-row"><Badge team={r.team} /><div class="who"><b>{r.team.name}</b><small>{r.hits.length ? r.hits.map((s) => `${s.name} +${s.pts}`).join(', ') : 'Better luck tomorrow'}</small></div><Tiles small n={r.points} /></li>)}</ul>
      : <Empty title="Nothing on the board">No one in your league has scored in this stretch.</Empty>)}
    {span !== 'week' && day?.games.length > 0 && <><h3 class="sub">Games</h3><ul class="games">{day.games.map((g) => {
      const ours = g.hits.map(([pid, hr, hbp]) => { const s = owner.get(pid); const n = s && (s.type === 'hr' ? hr : hbp); return n ? { s, n } : null; }).filter(Boolean);
      return <li key={g.id} class="card"><div class="line"><span>{g.away.abbr}</span><b>{g.away.runs ?? ''}</b></div><div class="line"><span>{g.home.abbr}</span><b>{g.home.runs ?? ''}</b></div>
        <small class={g.state === 'Live' ? 'on' : ''}>{g.state === 'Live' ? g.inning || 'Live' : g.state === 'Final' ? 'Final' : g.state === 'Off' ? g.detail : new Date(g.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>
        {ours.map(({ s, n }) => <p key={s.id}>{s.name} {n > 1 ? `${n} ` : ''}{s.type.toUpperCase()} <span>for {ctx.teamOf[s.teamId]?.name}</span></p>)}</li>; })}</ul></>}
  </section>;
}

export function TeamPage({ ctx, arg }) {
  const [edit, setEdit] = useState(false);
  const { stats, settings, spots, teams, myTeam, isCommish, moves } = ctx;
  const team = ctx.teamOf[arg] || myTeam;
  if (!team) return <Empty title="You don’t have a team">Open the standings to see everyone else’s.</Empty>;
  const row = standings(teams, spots, stats, settings).find((r) => r.team.id === team.id);
  const mine = spots.filter((s) => s.teamId === team.id).map((s) => ({ ...s, pts: spotPoints(s, stats, settings) })).sort((a, b) => !!a.droppedOn - !!b.droppedOn || b.pts - a.pts);
  const group = (type, label) => { const l = mine.filter((s) => s.type === type); const openSlots = settings[type + 'Slots'] - l.filter((s) => !s.droppedOn).length;
    return (l.length > 0 || openSlots > 0) && <><h3 class="sub">{label}</h3><ul class="card flush list">{l.map((s) => <li key={s.id}><button type="button" class={'prow tap' + (s.droppedOn ? ' dropped' : '')} onClick={() => ctx.openPlayer({ playerId: s.playerId, name: s.name, spot: s })}><span class="who"><b>{s.name}</b><small>{[stats?.players[s.playerId]?.[1], s.addedOn && `added ${shortDate(s.addedOn)}`, s.droppedOn && `dropped ${shortDate(s.droppedOn)}`].filter(Boolean).join(' · ')}</small></span><Tiles small n={s.pts} /></button></li>)}
      {openSlots > 0 && <li class="prow open">{plural(openSlots, 'open spot')}</li>}</ul></>; };
  const used = moves.filter((m) => m.teamId === team.id).length;
  return <section><div class="team-head" style={{ '--c': team.color }}><Badge team={team} size="lg" /><div><h2>{team.name}</h2><p>{team.owner || 'No owner yet'}</p></div><Tiles n={row.points} /></div>
    <p class="muted">{row.points || spots.length ? `Rank ${row.rank} of ${teams.length}. ` : ''}{used} of {plural(settings.maxMoves, 'move')} used{settings.moveDeadline ? `, deadline ${shortDate(settings.moveDeadline)}` : ''}.{row.adj ? ` Includes a ${row.adj > 0 ? '+' : ''}${row.adj} commissioner adjustment${team.adjustNote ? ` (${team.adjustNote})` : ''}.` : ''}</p>
    {(team.id === myTeam?.id || isCommish) && <Btn onClick={() => setEdit(true)}>Edit name and badge</Btn>}
    {group('hr', 'HR players')}{group('hbp', 'HBP players')}
    {edit && <EditTeam ctx={ctx} team={team} onClose={() => setEdit(false)} />}
  </section>;
}

function EditTeam({ ctx, team, onClose }) {
  const [f, setF] = useState({ name: team.name, emblem: team.emblem, color: team.color });
  const [busy, run] = useSave();
  return <Sheet title="Edit team" onClose={onClose}><form onSubmit={async (e) => { e.preventDefault(); if (await run(() => db.saveTeam(ctx.id, team.id, { ...f, name: f.name.trim() }), 'Team saved')) onClose(); }}>
    <div class="preview"><Badge team={f} size="lg" /></div>
    <Field label="Team name"><input required maxLength={30} value={f.name} onInput={(e) => setF({ ...f, name: e.target.value })} /></Field>
    <div class="field"><span>Badge</span><div class="picks">{db.EMBLEMS.map((x) => <button type="button" key={x} aria-label={`Badge ${x}`} aria-pressed={x === f.emblem} onClick={() => setF({ ...f, emblem: x })}>{x}</button>)}</div></div>
    <div class="field"><span>Color</span><div class="picks">{db.COLORS.map((x, i) => <button type="button" key={x} aria-label={`Color ${i + 1}`} aria-pressed={x === f.color} style={{ background: x }} onClick={() => setF({ ...f, color: x })} />)}</div></div>
    <button class="btn gold wide" disabled={busy || !f.name.trim()}>Save team</button></form></Sheet>;
}

export function PlayerSheet({ ctx, playerId, name, spot, onClose }) {
  const { stats, settings, spots, teamOf } = ctx;
  const p = stats?.players[playerId], tot = countBetween(stats, playerId), prior = stats?.prior?.[playerId] || [0, 0];
  const proj = stats?.proj?.[playerId];
  const s = spot || spots.find((x) => x.playerId === playerId && !x.droppedOn), log = [...(stats?.events[playerId] || [])].reverse();
  const from = [s?.addedOn, settings.startDate].filter(Boolean).sort().pop();
  const counts = (d) => s && (!from || d >= from) && (!s.droppedOn || d < s.droppedOn);
  return <Sheet title={p?.[0] || name} onClose={onClose}>
    <p class="muted">{[p?.[1], p?.[2]].filter(Boolean).join(' · ')}</p>
    <div class="stats"><div><Tiles n={tot.hr} /><small>HR this season</small></div><div><Tiles n={tot.hbp} /><small>HBP this season</small></div>{s && <div><Tiles n={spotPoints(s, stats, settings)} /><small>points for team</small></div>}</div>
    <p>{s ? <>{s.droppedOn ? 'Was' : 'Is'} an {s.type.toUpperCase()} player for <b>{teamOf[s.teamId]?.name}</b>{s.addedOn && `, since ${shortDate(s.addedOn)}`}{s.droppedOn && `, until ${shortDate(s.droppedOn)}`}.</> : 'Not on a team in your league.'} Last season: {prior[0]} HR, {prior[1]} HBP.{proj && ` Preseason projection: ${proj[0]} HR, ${proj[1]} HBP${proj[2] !== undefined ? ' if he plays regularly' : ''}.`}</p>
    <h3 class="sub">Every HR and HBP</h3>
    {log.length ? <ul class="list log">{log.map(([d, h, b]) => <li key={d}><span>{shortDate(d)}</span><span>{[h && `${h > 1 ? h + ' ' : ''}HR`, b && `${b > 1 ? b + ' ' : ''}HBP`].filter(Boolean).join(', ')}</span><small>{!s ? '' : !counts(d) ? 'not on team' : (s.type === 'hr' ? h : b) ? 'counted' : ''}</small></li>)}</ul> : <p class="muted">None yet this season.</p>}
  </Sheet>;
}
