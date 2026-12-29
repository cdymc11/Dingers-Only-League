import { useState } from 'preact/hooks';
import * as db from '../db.js';
import { LOGOS, LOGO_KEYS, logoColor, logoOf } from '../lib/logos.js';
import { draftValue, form, longest, splits } from '../lib/insights.js';
import { useDetail } from '../stats.js';
import { addDays, byMonth, countBetween, last30, latest, losingText, ordinal, projected, rosterOrder, spotPoints, standings, rank } from '../lib/scoring.js';
import { Badge, Bars, Btn, Card, Empty, Face, Field, Icon, Loading, Seg, Sheet, Shell, Tabs, Tiles, Top, plural, shortDate, useSave } from '../ui.jsx';
import { MoveLog } from './more.jsx';

const go = (p) => { location.hash = p; };
const BELL = 'M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4';
const lastName = (n) => n.split(' ').slice(1).join(' ') || n;
const signed = (n) => (n > 0 ? '+' : '') + n;

export const LeagueTabs = ({ ctx, on }) => <Tabs label="League" on={on} items={[['overview', 'Overview'], ['standings', 'Standings'], ['moves', 'Moves'], ['history', 'History']].map(([k, t]) => [k, t, `#/l/${ctx.id}/${k}`])} />;

const counted = ({ stats, games, today }) => shortDate(stats.lastDay > today ? today : games[today] ? today : stats.lastDay);

function Rows({ ctx, rows, head, cells }) {
  return <ol class="board"><li class="cols" aria-hidden="true"><span class="rk">#</span><span>Team</span>{head.map((h) => <span key={h}>{h}</span>)}</li>
    {rows.map((r) => <li key={r.team.id} class={[ctx.myTeam?.id === r.team.id && 'mine', r.status === 'lose' && 'loses'].filter(Boolean).join(' ')}><button type="button" onClick={() => go(`/l/${ctx.id}/team/${r.team.id}`)}>
      <span class="rk">{r.rank}</span><Badge team={r.team} /><span class="who"><b>{r.team.name}</b><small>{r.team.owner || 'No owner yet'}{r.status === 'lose' && <span class="sr">, losing spot</span>}</small></span>
      {cells(r).map((c, i) => <span key={i} class="num">{c}</span>)}<Tiles small n={r.points} /></button></li>)}</ol>;
}

export function Overview({ ctx }) {
  const { teams, spots, stats, settings, draft, id, isCommish, league, today } = ctx;
  const begin = !spots.length, open = teams.filter((t) => !t.ownerUid).length;
  const top = <Top title={league.name} back={() => go('/')} sub={ctx.live ? <span class="live">Games in progress</span> : `${plural(teams.length, 'team')}, ${league.season} season`} right={<a class="icon" href="#/alerts" aria-label="Notifications"><Icon d={BELL} /></a>} />;
  const wrap = (x) => <Shell ctx={ctx} top={top} tabs={<LeagueTabs ctx={ctx} on="overview" />}>{x}</Shell>;
  const detail = useDetail(stats);
  if (!stats && !begin) return wrap(<Loading text="Counting dingers" />);
  const far = longest(detail, settings, spots, 3), value = draftValue(spots, stats, settings, today);
  const steals = value.filter((v) => v.call === 'steal').slice(0, 2), busts = value.filter((v) => v.call === 'bust').slice(-2);
  const rows = standings(teams, spots, stats, settings), range = last30(stats, today), news = latest(spots, stats, settings, 5);
  const month = (r) => standings([r.team], spots, stats, settings, range)[0].points;
  const [a, b] = rows, ma = b && month(a), mb = b && month(b);
  const side = (r) => <a href={`#/l/${id}/team/${r.team.id}`}><Badge team={r.team} size="md" /><b>{r.team.name}</b><small>{[r.team.owner, ordinal(r.rank)].filter(Boolean).join(', ')}</small><Tiles n={r.points} /></a>;
  return wrap(<section>
    {(begin || ctx.drafting) && <div class="card callout"><h2>{draft?.status === 'active' || draft?.status === 'paused' ? 'The draft is on' : 'Draft day is next'}</h2>
      <p>{open ? `${plural(open, 'team')} still ${open === 1 ? 'needs' : 'need'} an owner.` : 'Every team has an owner.'}</p>
      <div class="row-btns"><Btn kind="primary" onClick={() => go(`/l/${id}/draft`)}>{draft?.status === 'active' ? 'Go to the draft' : 'See the draft'}</Btn><Btn onClick={() => go(`/l/${id}/people`)}>Invite friends</Btn></div>
      {isCommish && begin && <p class="muted">Set your scoring and rosters under More, then Commissioner.</p>}</div>}
    {news.length > 0 && b && <Card title="The race for first"><div class="race"><div class="sides">{side(a)}<span>vs</span>{side(b)}</div>
      {ma + mb > 0 && <><div class="split" aria-hidden="true"><i style={{ flex: Math.max(0, ma) }} /><i style={{ flex: Math.max(0, mb) }} /></div><p><b>{ma}</b><span>Points, last 30 days</span><b>{mb}</b></p></>}</div></Card>}
    {news.length > 0 && <Card title="Latest dingers" more="See all" href={`#/l/${id}/recent`}><ul class="list">{news.map((x) => <li key={x.spot.id + x.day}><button type="button" class="prow" onClick={() => ctx.openPlayer({ playerId: x.spot.playerId, name: x.spot.name, spot: x.spot })}>
      <Face mlb={stats.players[x.spot.playerId]?.[1]} size="md" /><span class="who"><b class="headline">{headline(x)}</b><small>For {ctx.teamOf[x.spot.teamId]?.name}, {shortDate(x.day)}</small></span><b class="plus">{signed(x.points)}</b></button></li>)}</ul></Card>}
    <Card title={begin ? 'Teams' : 'Standings'} more={rows.length > 5 ? 'Full standings' : null} href={`#/l/${id}/standings`}><Rows ctx={ctx} rows={begin ? rows : rows.slice(0, 5)} head={begin ? ['Pts'] : ['30 days', 'Pts']} cells={(r) => (begin ? [] : [month(r)])} /></Card>
    {far.length > 0 && <Card title="Longest dingers" more="See all" href={`#/l/${id}/longest`}><FarList ctx={ctx} rows={far} /></Card>}
    {steals.length + busts.length > 0 && <Card title="Draft steals and busts" more="See all" href={`#/l/${id}/value`}><ValueList ctx={ctx} rows={[...steals, ...busts]} /></Card>}
    {stats?.lastDay && <p class="muted center">Counted through {counted(ctx)}</p>}
  </section>);
}
function headline({ spot, n, total }) {
  const who = lastName(spot.name);
  if (spot.type === 'hbp') return n > 1 ? `${who} plunked ${n === 2 ? 'twice' : `${n} times`} in a day` : total === 1 ? `${who} takes his first plunking` : `${who} plunked for the ${ordinal(total)} time`;
  return n > 1 ? `${who} goes deep ${n === 2 ? 'twice' : `${n} times`}, now at ${total}` : `${who} hits No. ${total}`;
}

const FarList = ({ ctx, rows, ranked }) => <ol class="list">{rows.map((x, i) => { const p = ctx.stats.players[x.id], s = x.spot, name = s?.name || p?.[0] || 'Unknown player';
  return <li key={x.id + x.day + i}><button type="button" class="prow tap" onClick={() => ctx.openPlayer({ playerId: x.id, name, spot: s })}>{ranked && <span class="rk">{i + 1}</span>}<Face mlb={p?.[1]} />
    <span class="who"><b>{name}</b><small>{[s ? ctx.teamOf[s.teamId]?.name : p?.[1], shortDate(x.day), x.pitcher && `off ${x.pitcher}`].filter(Boolean).join(', ')}</small></span><Tiles small n={x.feet} /><small class="unit">ft</small></button></li>; })}</ol>;

const ValueList = ({ ctx, rows }) => <ul class="list">{rows.map(({ spot: s, type, n, pick, diff, call }) => <li key={s.id}><button type="button" class="prow tap" onClick={() => ctx.openPlayer({ playerId: s.playerId, name: s.name, spot: s })}><Face mlb={ctx.stats.players[s.playerId]?.[1]} />
  <span class="who"><b>{s.name}</b><small>{ctx.teamOf[s.teamId]?.name}, pick {pick}, {n} {type.toUpperCase()}</small></span><span class={'verdict ' + call}>{call === 'steal' ? 'Steal' : 'Bust'}</span><Tiles small n={signed(diff)} /></button></li>)}</ul>;

export function Longest({ ctx }) {
  const [scope, setScope] = useState('league');
  const detail = useDetail(ctx.stats);
  const rows = longest(detail, ctx.settings, scope === 'league' ? ctx.spots : null);
  return <Shell ctx={ctx} top={<Top title="Longest dingers" back sub={ctx.league.name} />}><section>
    <Seg label="Who" value={scope} onChange={setScope} options={[['league', 'Our league'], ['mlb', 'All MLB']]} />
    {!ctx.stats || detail === null ? <Loading text="Measuring dingers" /> : rows.length ? <><div class="card flush"><FarList ctx={ctx} rows={rows} ranked /></div>
      <p class="muted">{scope === 'league' ? 'Home runs that counted for a team in your league.' : 'The 50 longest home runs in the majors this season.'} Distances come in a few hours after each game.</p></>
      : <Empty title="Nothing measured yet">Distances show up a few hours after each game.</Empty>}
  </section></Shell>;
}

export function DraftValue({ ctx }) {
  const [view, setView] = useState('steals');
  const { stats, spots, settings, today } = ctx;
  const all = draftValue(spots, stats, settings, today), rows = view === 'steals' ? all.filter((v) => v.call === 'steal') : all.filter((v) => v.call === 'bust').reverse();
  return <Shell ctx={ctx} top={<Top title="Draft value" back sub={ctx.league.name} />}><section>
    <Seg label="Show" value={view} onChange={setView} options={[['steals', 'Steals'], ['busts', 'Busts']]} />
    {!stats && spots.length ? <Loading text="Grading the draft" /> : rows.length ? <><div class="card flush"><ValueList ctx={ctx} rows={rows} /></div>
      <p class="muted">The number is points above or below what that pick should bring: the best season so far for the first pick, the second best for the second, and so on. It counts the player’s whole season, even after being dropped. Picks that landed close to what they should bring aren’t listed.</p></>
      : all.length ? <Empty title={`No ${view} yet`}>{view === 'steals' ? 'Nobody is far ahead of their draft spot.' : 'Nobody is far behind their draft spot.'}</Empty> : <Empty title="Too early to say">Steals and busts show up three weeks into the season, for leagues that drafted in the app.</Empty>}
  </section></Shell>;
}

export function Standings({ ctx, tab }) {
  const { teams, spots, stats, settings, today, league } = ctx;
  const [view, setView] = useState(tab === 'projected' ? 'projected' : 'season');
  const wrap = (x) => <Shell ctx={ctx} top={<Top title="Standings" sub={league.name} />} tabs={<LeagueTabs ctx={ctx} on="standings" />}><section>
    <Seg label="Which points" value={view} onChange={setView} options={[['season', 'Season'], ['month', 'Last 30 days'], ['projected', 'Projected']]} />{x}</section></Shell>;
  if (!stats && spots.length) return wrap(<Loading text="Counting dingers" />);
  const range = last30(stats, today), now = standings(teams, spots, stats, settings);
  const month = standings(teams, spots, stats, settings, range), of = (l, r) => l.find((x) => x.team.id === r.team.id);
  if (view === 'month') return wrap(<><Rows ctx={ctx} rows={month.map((r) => ({ ...r, status: null }))} head={['HR', 'HBP', 'Pts']} cells={(r) => [r.hr, r.hbp]} />
    <p class="muted">Points from {shortDate(range.since)} to {shortDate(range.through)}. This doesn’t decide who wins or loses.</p></>);
  if (view === 'projected') return wrap(!spots.length ? <Empty title="Nothing to project yet">Check back once the draft is done.</Empty> : <><Rows ctx={ctx} rows={projected(teams, spots, stats, settings, today)} head={['Now', 'Finish']} cells={(r) => [of(now, r).points]} />
    <p class="muted">Points so far, plus the rest of the season at a blend of each player’s preseason projection and this year’s pace. Projections use the last three seasons, minor leagues included, and assume rookies play regularly.</p></>);
  return wrap(<><Rows ctx={ctx} rows={now} head={['Behind', '30 days', 'Pts']} cells={(r) => [Math.round((now[0].points - r.points) * 100) / 100, of(month, r).points]} />
    <p class="key-line"><i />Losing places: {losingText(settings, teams.length)}</p>
    {stats?.lastDay && <p class="muted center">Counted through {counted(ctx)}</p>}</>);
}

export function MovesPage({ ctx }) {
  return <Shell ctx={ctx} top={<Top title="Moves" sub={ctx.league.name} />} tabs={<LeagueTabs ctx={ctx} on="moves" />}><section>
    {ctx.isCommish ? <Btn kind="primary wide" onClick={() => go(`/l/${ctx.id}/commish/moves`)}>Make a move</Btn> : <p class="muted">Want to make a move? Your commissioner enters it.</p>}
    <MoveLog ctx={ctx} /></section></Shell>;
}

const flat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function Players({ ctx }) {
  const [type, setType] = useState('hr');
  const [scope, setScope] = useState('league');
  const [q, setQ] = useState('');
  const { stats, spots, settings, teamOf } = ctx;
  const wrap = (x) => <Shell ctx={ctx} top={<Top title="Players" sub={ctx.league.name} />}>{x}</Shell>;
  if (!stats) return wrap(<Loading text="Loading players" />);
  const i = type === 'hr' ? 1 : 2, holder = new Map(spots.filter((s) => !s.droppedOn).map((s) => [s.playerId, s])), range = last30(stats, ctx.today), words = flat(q).split(/\s+/).filter(Boolean);
  let rows;
  if (scope === 'league') rows = spots.filter((s) => s.type === type).map((s) => ({ key: s.id, id: s.playerId, name: s.name, spot: s, team: { name: s.name }, fantasy: teamOf[s.teamId], n: spotPoints(s, stats, settings), month: spotPoints(s, stats, settings, range) }));
  else rows = Object.entries(stats.events).map(([id, ev]) => { const s = holder.get(Number(id)), name = stats.players[id]?.[0] || s?.name || 'Unknown player'; return { key: id, id: Number(id), name, team: { name }, fantasy: s && teamOf[s.teamId], n: ev.reduce((a, e) => a + e[i], 0), month: countBetween(stats, id, range.since, null, range.through)[type] }; }).filter((r) => r.n && (scope === 'mlb' || !r.fantasy));
  const any = rows.length;
  rows = rank(rows, 'n').filter((r) => words.every((w) => flat(`${r.name} ${stats.players[r.id]?.[1] || ''}`).includes(w))).slice(0, 100);
  return wrap(<section>
    <input class="search" type="search" placeholder="Search players or MLB teams" aria-label="Search players" value={q} onInput={(e) => setQ(e.target.value)} />
    <Seg label="Who" value={scope} onChange={setScope} options={[['league', 'Our league'], ['free', 'Available'], ['mlb', 'All MLB']]} />
    <Seg label="Stat" value={type} onChange={setType} options={[['hr', 'Home runs'], ['hbp', 'Hit by pitch']]} />
    {rows.length ? <div class="card flush"><div class="cols"><span>Player</span><span>30 days</span><span>{scope === 'league' ? 'Pts' : type.toUpperCase()}</span></div><ol class="list">{rows.map((r) => <li key={r.key}><button type="button" class={'prow tap' + (r.spot?.droppedOn ? ' dropped' : '')} onClick={() => ctx.openPlayer({ playerId: r.id, name: r.name, spot: r.spot })}>
      <span class="rk">{r.rank}</span><Face mlb={stats.players[r.id]?.[1]} /><span class="who"><b>{r.name}</b><small>{[stats.players[r.id]?.[1], r.fantasy?.name || (scope === 'mlb' && 'Available'), r.spot?.droppedOn && 'dropped'].filter(Boolean).join(' · ')}</small></span><span class="num">{r.month}</span><Tiles small n={r.n} /></button></li>)}</ol></div>
      : any ? <Empty title="No players found">Check the spelling, or try just a last name.</Empty>
      : <Empty title={scope === 'league' ? 'Nobody drafted yet' : 'No games yet'}>{scope === 'league' ? 'Players show up here once the draft starts.' : 'Leaders show up after Opening Day.'}</Empty>}
  </section>);
}

export function Recent({ ctx }) {
  const { stats, settings, teams, spots, today, games, league } = ctx;
  const top = <Top title="Scores" sub={ctx.live ? <span class="live">Games in progress</span> : league.name} />;
  const past = stats && today > stats.seasonEnd;
  const [span, setSpan] = useState('today');
  if (!stats) return <Shell ctx={ctx} top={top}><Loading text="Loading recent games" /></Shell>;
  if (today < stats.seasonStart) return <Shell ctx={ctx} top={top}><Empty title="No games yet">The {league.season} season starts {shortDate(stats.seasonStart)}.</Empty></Shell>;
  const end = past ? stats.seasonEnd : today;
  const dow = new Date(end + 'T12:00:00Z').getUTCDay();
  const range = { today: [end, end], yesterday: [addDays(end, -1), addDays(end, -1)], week: [addDays(end, -((dow + 6) % 7)), end] }[span];
  const inPlay = (s) => ({ ...s, pts: spotPoints(s, stats, settings, { since: range[0], through: range[1] }) });
  const all = spots.map(inPlay).filter((s) => s.pts);
  const rows = teams.map((team) => { const hits = all.filter((s) => s.teamId === team.id).sort((a, b) => b.pts - a.pts); return { team, hits, points: Math.round(hits.reduce((n, s) => n + s.pts, 0) * 100) / 100 }; }).sort((a, b) => b.points - a.points);
  const day = games[range[0]];
  const owner = new Map(spots.filter((s) => !s.droppedOn).map((s) => [s.playerId, s]));
  return <Shell ctx={ctx} top={top}><section>
    <Seg label="When" value={span} onChange={setSpan} options={[['today', past ? 'Last day' : 'Today'], ['yesterday', past ? 'Day before' : 'Yesterday'], ['week', past ? 'Last week' : 'This week']]} />
    <p class="muted">{range[0] === range[1] ? shortDate(range[0]) : `${shortDate(range[0])} to ${shortDate(range[1])}`}</p>
    {spots.length > 0 && (all.length ? <ul class="card flush list">{rows.map((r) => <li key={r.team.id} class="recent-row"><Badge team={r.team} /><div class="who"><b>{r.team.name}</b><small>{r.hits.length ? r.hits.map((s) => `${s.name} +${s.pts}`).join(', ') : 'Better luck tomorrow'}</small></div><Tiles small n={r.points} /></li>)}</ul>
      : <Empty title="Nothing on the board">No one in your league has scored in this stretch.</Empty>)}
    {span !== 'week' && day?.games.length > 0 && <><h3 class="sub">Games</h3><ul class="games">{day.games.map((g) => {
      const ours = g.hits.map(([pid, hr, hbp]) => { const s = owner.get(pid); const n = s && (s.type === 'hr' ? hr : hbp); return n ? { s, n } : null; }).filter(Boolean);
      return <li key={g.id} class="card"><div class="line"><span>{g.away.abbr}</span><b>{g.away.runs ?? ''}</b></div><div class="line"><span>{g.home.abbr}</span><b>{g.home.runs ?? ''}</b></div>
        <small class={g.state === 'Live' ? 'on' : ''}>{g.state === 'Live' ? g.inning || 'Live' : g.state === 'Final' ? 'Final' : g.state === 'Off' ? g.detail : new Date(g.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>
        {ours.map(({ s, n }) => <p key={s.id}>{s.name} {n > 1 ? `${n} ` : ''}{s.type.toUpperCase()} <span>for {ctx.teamOf[s.teamId]?.name}</span></p>)}</li>; })}</ul></>}
  </section></Shell>;
}

export function TeamPage({ ctx, arg, sub }) {
  const [edit, setEdit] = useState(false);
  const { stats, settings, spots, teams, myTeam, isCommish, moves, today, id } = ctx;
  const team = teamPick(ctx, arg);
  if (!team) return <Shell ctx={ctx} top={<Top title="My team" sub={ctx.league.name} />}><Empty title="You don’t have a team">Open the standings to see everyone else’s.</Empty></Shell>;
  const row = standings(teams, spots, stats, settings).find((r) => r.team.id === team.id), range = last30(stats, today);
  const mine = rosterOrder(spots.filter((s) => s.teamId === team.id), moves).map((s) => ({ ...s, pts: spotPoints(s, stats, settings), month: spotPoints(s, stats, settings, range) }));
  const group = (type, label) => { const l = mine.filter((s) => s.type === type); const openSlots = settings[type + 'Slots'] - l.filter((s) => !s.droppedOn).length;
    return (l.length > 0 || openSlots > 0) && <Card title={label}>{l.length > 0 && <div class="cols"><span>Player</span><span>30 days</span><span>Pts</span></div>}<ul class="list roster">{l.map((s) => <li key={s.id}><button type="button" class={'prow tap' + (s.droppedOn ? ' dropped' : '')} onClick={() => ctx.openPlayer({ playerId: s.playerId, name: s.name, spot: s })}><Face mlb={stats?.players[s.playerId]?.[1]} /><span class="who"><b>{s.name}</b><small>{[(stats?.players[s.playerId] || []).slice(1).filter(Boolean).join(' '), s.addedOn && `added ${shortDate(s.addedOn)}`, s.droppedOn && `dropped ${shortDate(s.droppedOn)}`].filter(Boolean).join(' · ')}</small></span><span class="num">{s.month}</span><Tiles small n={s.pts} /></button></li>)}
      {openSlots > 0 && <li class="prow open">{plural(openSlots, 'open spot')}</li>}</ul></Card>; };
  const used = moves.filter((m) => m.teamId === team.id).length, left = Math.max(0, settings.maxMoves - used), closed = settings.moveDeadline && today > settings.moveDeadline;
  const view = ['stats', 'moves'].includes(sub) ? sub : 'roster', canEdit = team.id === myTeam?.id || isCommish;
  return <Shell ctx={ctx} top={<Top title={team.name} back={team.id !== myTeam?.id} left={<Badge team={team} size="lg" />} sub={`${team.owner || 'No owner yet'}${spots.length ? `, ${ordinal(row.rank)} of ${teams.length}` : ''}`} right={<div class="score"><Tiles n={row.points} /><small>points</small></div>} />}
    tabs={<Tabs label="Team" on={view} items={[['roster', 'Roster'], ['stats', 'Stats'], ['moves', 'Moves']].map(([k, t]) => [k, t, `#/l/${id}/team/${team.id}/${k}`])} />}><section>
    {view === 'roster' && <>
      <div class="bar"><p>{closed ? `Moves closed ${shortDate(settings.moveDeadline)}` : `${plural(left, 'move')} left${settings.moveDeadline ? `, until ${shortDate(settings.moveDeadline)}` : ''}`}</p>{canEdit && <Btn onClick={() => setEdit(true)}>Edit team</Btn>}{isCommish && spots.length > 0 && <Btn kind="primary" onClick={() => go(`/l/${id}/commish/moves/${team.id}`)}>Make a move</Btn>}</div>
      {row.adj !== 0 && <p class="note">Includes a {signed(row.adj)} commissioner adjustment{team.adjustNote ? ` (${team.adjustNote})` : ''}.</p>}
      {group('hr', 'Home runs')}{group('hbp', 'Hit by pitch')}</>}
    {view === 'stats' && <TeamStats ctx={ctx} row={row} mine={mine} />}
    {view === 'moves' && <MoveLog ctx={ctx} teamId={team.id} />}
    {edit && <EditTeam ctx={ctx} team={team} onClose={() => setEdit(false)} />}
  </section></Shell>;
}
const teamPick = (ctx, arg) => ctx.teamOf[arg] || ctx.myTeam;

function TeamStats({ ctx, row, mine }) {
  const { stats, settings, today } = ctx;
  if (!stats || !mine.length || today < stats.seasonStart) return <Empty title="No stats yet">These fill in once the season starts.</Empty>;
  const hits = latest(mine, stats, settings), best = byMonth(hits.map((x) => [x.day, x.points]), stats, today);
  const month = mine.reduce((n, s) => n + s.month, 0), top = [...mine].sort((a, b) => b.pts - a.pts)[0];
  return <><div class="card stats"><div><Tiles n={row.hr} /><small>Home runs</small></div><div><Tiles n={row.hbp} /><small>Hit by pitch</small></div><div><Tiles n={Math.round(month * 100) / 100} /><small>Last 30 days</small></div></div>
    <Card title="Points by month"><Bars label="Points by month" rows={best} /></Card>
    {top.pts > 0 && <p class="muted">{top.name} leads the team with {plural(top.pts, 'point')}.</p>}</>;
}

function EditTeam({ ctx, team, onClose }) {
  const now = logoOf(team.emblem);
  const [f, setF] = useState({ name: team.name, emblem: now });
  const [busy, run] = useSave();
  const used = new Set(ctx.teams.filter((t) => t.id !== team.id).map((t) => logoOf(t.emblem)));
  return <Sheet title="Edit team" onClose={onClose}><form onSubmit={async (e) => { e.preventDefault(); if (await run(() => db.saveTeam(ctx.id, team.id, { name: f.name.trim(), emblem: f.emblem, color: logoColor(f.emblem) }), 'Team saved')) onClose(); }}>
    <div class="preview"><Badge team={f} size="xl" /></div>
    <Field label="Team name"><input required maxLength={30} value={f.name} onInput={(e) => setF({ ...f, name: e.target.value })} /></Field>
    <div class="field"><span>Logo</span><small>Faded logos belong to another team.</small><div class="logos">{LOGO_KEYS.map((k) => <button type="button" key={k} aria-label={LOGOS[k][0]} aria-pressed={k === f.emblem} disabled={used.has(k) && k !== now} onClick={() => setF({ ...f, emblem: k })}><Badge team={{ emblem: k }} size="md" /></button>)}</div></div>
    <button class="btn primary wide stick" disabled={busy || !f.name.trim()}>Save team</button></form></Sheet>;
}

export function PlayerSheet({ ctx, playerId, name, spot, onClose }) {
  const { stats, settings, spots, teamOf, today } = ctx;
  const p = stats?.players[playerId], tot = countBetween(stats, playerId), prior = stats?.prior?.[playerId] || [0, 0];
  const proj = stats?.proj?.[playerId];
  const s = spot || spots.find((x) => x.playerId === playerId && !x.droppedOn), log = [...(stats?.events[playerId] || [])].reverse();
  const from = [s?.addedOn, settings.startDate].filter(Boolean).sort().pop();
  const counts = (d) => s && (!from || d >= from) && (!s.droppedOn || d < s.droppedOn);
  const type = s?.type || (tot.hbp > tot.hr ? 'hbp' : 'hr'), i = type === 'hr' ? 1 : 2, range = last30(stats, today);
  const month = countBetween(stats, playerId, range.since, null, range.through)[type];
  const detail = useDetail(stats), f = stats?.lastDay && form(stats.events[playerId], type, stats, today), cut = detail && splits(detail.splits[playerId], type);
  const T = type.toUpperCase(), how = (d) => (detail && detail.hr[playerId] || []).filter((h) => h[0] === d);
  return <Sheet title={p?.[0] || name} onClose={onClose} sub={<>{p?.slice(1).filter(Boolean).join(', ')}{s && <><br />{s.droppedOn ? 'Was on' : 'On'} {teamOf[s.teamId]?.name}, {s.type.toUpperCase()} slot</>}</>} art={<Face mlb={p?.[1]} size="xl" />}>
    <div class="stats"><div><Tiles n={tot.hr} /><small>Home runs</small></div><div><Tiles n={tot.hbp} /><small>Hit by pitch</small></div><div><Tiles n={month} /><small>{type.toUpperCase()}, 30 days</small></div>{s && <div><Tiles n={spotPoints(s, stats, settings)} /><small>Points for team</small></div>}</div>
    {f && f.total > 0 && <Card title="Pace and streaks"><div class="stats three">
      <div><Tiles n={f.over ? proj?.[i - 1] ?? '–' : f.pace ?? '–'} /><small>{f.over ? 'Was projected' : 'On pace for'}</small></div><div><Tiles n={cut?.every ?? '–'} /><small>{type === 'hr' ? 'At-bats' : 'Trips'} per {T}</small></div><div><Tiles n={f.over ? shortDate(f.last) : f.since} /><small>{f.over ? `Last ${T}` : `Days since last ${T}`}</small></div></div>
      <p class="muted">{f.wait > 0 && `Longest wait between ${T}s: ${plural(f.wait, 'day')}. `}{f.multi > 0 && `Two or more in a day: ${plural(f.multi, 'time')}.`}</p></Card>}
    {cut?.n > 0 && <Card title={type === 'hr' ? 'Where they come from' : 'Where the plunkings come from'}><Split type={type} a={['Home', cut.h]} b={['Away', cut.a]} /><Split type={type} a={['Off lefties', cut.vl]} b={['Off righties', cut.vr]} /></Card>}
    {log.length > 0 && stats && <Card title={type === 'hr' ? 'Home runs by month' : 'Hit by pitch by month'}><Bars label="By month" rows={byMonth(log.map((e) => [e[0], e[i]]), stats, today)} /></Card>}
    <p>{s ? (s.addedOn || s.droppedOn) && `${teamOf[s.teamId]?.name} ${s.droppedOn ? 'had' : 'has had'} him${s.addedOn ? ` since ${shortDate(s.addedOn)}` : ''}${s.droppedOn ? ` until ${shortDate(s.droppedOn)}` : ''}. ` : 'Not on a team in your league. '}Last season: {prior[0]} HR, {prior[1]} HBP.{proj && ` Preseason projection: ${proj[0]} HR, ${proj[1]} HBP${proj[2] !== undefined ? ' if he plays regularly' : ''}.`}</p>
    <Card title="Every HR and HBP">{log.length ? <ul class="list log">{log.map(([d, h, b]) => <li key={d}><span>{shortDate(d)}</span><span>{[h && `${h > 1 ? h + ' ' : ''}HR`, b && `${b > 1 ? b + ' ' : ''}HBP`].filter(Boolean).join(', ')}</span><small>{!s ? '' : !counts(d) ? 'not on team' : (s.type === 'hr' ? h : b) ? 'counted' : ''}</small>{how(d).map((x, k) => <p key={k}>{describe(x)}</p>)}</li>)}</ul> : <p class="muted pad">None yet this season.</p>}</Card>
  </Sheet>;
}

// "412 ft, 107 mph, off Rhett Lowder’s slider in the 3rd"
const describe = ([, feet, mph, pitch, pitcher, inning]) => [feet && `${feet} ft`, mph && `${mph} mph`, pitcher && `${pitch.toLowerCase() || 'pitch'} from ${pitcher}${inning ? `, ${ordinal(inning)} inning` : ''}`].filter(Boolean).join(', ');

function Split({ type, a, b }) {
  const rate = ({ every }) => (every ? `1 every ${every} ${type === 'hr' ? 'at-bats' : 'trips'}` : 'None yet');
  return <div class="halves"><p><b>{a[0]}</b><b>{b[0]}</b></p><p class="big"><b>{a[1].n}</b><span class="split" aria-hidden="true">{a[1].n > 0 && <i style={{ flex: a[1].n }} />}{b[1].n > 0 && <i class="b" style={{ flex: b[1].n }} />}</span><b>{b[1].n}</b></p><p><small>{rate(a[1])}</small><small>{rate(b[1])}</small></p></div>;
}
