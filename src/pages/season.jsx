import { useState } from 'preact/hooks';
import * as db from '../db.js';
import { LOGOS, LOGO_KEYS, logoColor, logoOf } from '../lib/logos.js';
import { enoughTries, form, longest, sortValue, sorts, splits } from '../lib/insights.js';
import { useDetail } from '../stats.js';
import { addDays, byMonth, countBetween, last30, latest, losingText, ordinal, projected, rosterOrder, spotPoints, standings, rank } from '../lib/scoring.js';
import { Kay, Badge, Bars, Btn, Card, Empty, Face, Field, Icon, Loading, Seg, Sheet, Shell, Tabs, Tiles, Top, plural, shortDate, useSave } from '../ui.jsx';
import { Field as Diamond, canStand } from '../field.jsx';
import { SPOTS, placeName, placeOf, roomFor } from '../lib/lineup.js';
import { MoveLog } from './more.jsx';

const go = (p) => { location.hash = p; };
const lastName = (n) => n.split(' ').slice(1).join(' ') || n;
const signed = (n) => (n > 0 ? '+' : '') + n;

const tabsFor = (label, items) => ({ ctx, on }) => <Tabs label={label} on={on} items={items.map(([k, t]) => [k, t, `#/l/${ctx.id}/${k}`])} />;
export const HomeTabs = tabsFor('Home', [['standings', 'Standings'], ['history', 'Season chart']]);
const PlayerTabs = tabsFor('Players', [['players', 'All players'], ['longest', 'Longest dingers']]);

// The league's name opens the list of your leagues.
export function HomeTop({ ctx }) {
  const [open, setOpen] = useState(false);
  const { league, teams, id } = ctx;
  return <><Top mine name={league.name} title={<button type="button" class="switch" aria-haspopup="dialog" onClick={() => setOpen(true)}>{league.name}<Icon name="open" /></button>}
    sub={ctx.live ? <span class="live">Games in progress</span> : `${plural(teams.length, 'team')}, ${league.season} season`} />
    {open && <Sheet title="Your leagues" onClose={() => setOpen(false)}><ul class="list">{ctx.leagues.map((l) => <li key={l.id}><button type="button" class="nav-row" aria-current={l.id === id ? 'true' : undefined} onClick={() => { setOpen(false); go(`/l/${l.id}/standings`); }}><b>{l.name}</b><Icon name={l.id === id ? 'check' : 'go'} /></button></li>)}</ul>
      <Btn kind="wide" onClick={() => go('/')}>Start or join a league</Btn></Sheet>}</>;
}

const counted = ({ stats, games, today }) => shortDate(stats.lastDay > today ? today : games[today] ? today : stats.lastDay);

function Rows({ ctx, rows, head, cells, tight, lead }) {
  return <ol class={tight ? 'board tight' : 'board'}><li class="cols" aria-hidden="true"><span class="rk">#</span><span>Team</span>{head.map((h) => <span key={h}>{h}</span>)}<span class="go-gap" /></li>
    {rows.map((r) => <li key={r.team.id} class={[ctx.myTeam?.id === r.team.id && 'mine', r.status === 'lose' && 'loses'].filter(Boolean).join(' ')}><button type="button" onClick={() => go(`/l/${ctx.id}/team/${r.team.id}`)}>
      <span class="rk">{r.rank}</span><Badge team={r.team} k={r.status === 'lose'} /><span class="who"><b>{lead && r.rank === 1 && r.points > 0 ? <span class="swoosh">{r.team.name}</span> : r.team.name}</b><small>{r.team.owner || 'No owner yet'}{r.status === 'lose' && <span class="sr">, losing spot</span>}</small></span>
      {cells(r).map((c, i) => <span key={i} class="num">{c}</span>)}<Tiles small n={r.points} /><Icon name="go" /></button></li>)}</ol>;
}

// Home is the standings. Until the draft is done there's nothing to rank, so it's the draft and who's in.
export function Home({ ctx, tab }) {
  const { teams, spots, stats, settings, draft, id, isCommish, today, drafting } = ctx;
  const [view, setView] = useState(tab === 'projected' ? 'projected' : 'season');
  const wrap = (x) => <Shell ctx={ctx} top={<HomeTop ctx={ctx} />} tabs={!drafting && <HomeTabs ctx={ctx} on="standings" />}><section>{x}</section></Shell>;
  if (!stats && spots.length) return wrap(<Loading text="Counting dingers" />);
  const now = standings(teams, spots, stats, settings);
  if (drafting) {
    const open = teams.filter((t) => !t.ownerUid).length;
    return wrap(<><div class="card callout"><h2>{draft?.status === 'active' || draft?.status === 'paused' ? draft.status === 'paused' ? 'Rain delay' : 'The draft is on' : 'Draft day is next'}</h2>
      <p>{open ? `${plural(open, 'team')} still ${open === 1 ? 'needs' : 'need'} an owner.` : 'Every team has an owner.'}</p>
      <div class="row-btns"><Btn kind="primary" onClick={() => go(`/l/${id}/draft`)}>{draft?.status === 'active' ? 'Go to the draft' : 'See the draft'}</Btn><Btn onClick={() => go(`/l/${id}/people`)}>Invite friends</Btn></div>
      {isCommish && !spots.length && <p class="muted">Set your scoring and rosters under League, then Commissioner.</p>}</div>
      <Card title="Teams"><Rows ctx={ctx} rows={now} head={['Pts']} cells={() => []} /></Card></>);
  }
  const range = last30(stats, today), month = standings(teams, spots, stats, settings, range), of = (l, r) => l.find((x) => x.team.id === r.team.id), news = latest(spots, stats, settings, 5);
  return wrap(<><Seg label="Which points" value={view} onChange={setView} options={[['season', 'Season'], ['month', 'Last 30 days'], ['projected', 'Projected']]} />
    {view === 'season' && <><Rows ctx={ctx} tight lead rows={now} head={['Behind', '30 days', 'Pts']} cells={(r) => [Math.round((now[0].points - r.points) * 100) / 100, of(month, r).points]} />
      <p class="key-line"><Kay />Losing places: {losingText(settings, teams.length)}</p></>}
    {view === 'month' && <><Rows ctx={ctx} rows={month.map((r) => ({ ...r, status: null }))} head={['HR', 'HBP', 'Pts']} cells={(r) => [r.hr, r.hbp]} />
      <p class="muted">Points from {shortDate(range.since)} to {shortDate(range.through)}. This doesn’t decide who wins or loses.</p></>}
    {view === 'projected' && <><Rows ctx={ctx} rows={projected(teams, spots, stats, settings, today)} head={['Now', 'Finish']} cells={(r) => [of(now, r).points]} />
      <p class="muted">Points so far, plus the rest of the season at a blend of each player’s preseason projection and this year’s pace. Projections use the last three seasons, minor leagues included, and assume rookies play regularly.</p></>}
    {news.length > 0 && <Card title="Latest dingers" more="Scores" href={`#/l/${id}/recent`}><ul class="list">{news.map((x) => <li key={x.spot.id + x.day}><button type="button" class="prow" onClick={() => ctx.openPlayer({ playerId: x.spot.playerId, name: x.spot.name, spot: x.spot })}>
      <Face mlb={stats.players[x.spot.playerId]?.[1]} size="md" /><span class="who"><b>{headline(x)}</b><small>For {ctx.teamOf[x.spot.teamId]?.name}, {shortDate(x.day)}</small></span><b class="plus">{signed(x.points)}</b><Icon name="go" /></button></li>)}</ul></Card>}
    {stats?.lastDay && <p class="muted center">Counted through {counted(ctx)}</p>}</>);
}
function headline({ spot, n, total }) {
  const who = lastName(spot.name);
  if (spot.type === 'hbp') return n > 1 ? `${who} plunked ${n === 2 ? 'twice' : `${n} times`} in a day` : total === 1 ? `${who} takes his first plunking` : `${who} plunked for the ${ordinal(total)} time`;
  return n > 1 ? `${who} goes deep ${n === 2 ? 'twice' : `${n} times`}, now at ${total}` : `${who} hits No. ${total}`;
}

const FarList = ({ ctx, rows, ranked }) => <ol class="list">{rows.map((x, i) => { const p = ctx.stats.players[x.id], s = x.spot, name = s?.name || p?.[0] || 'Unknown player';
  return <li key={x.id + x.day + i}><button type="button" class="prow tap" onClick={() => ctx.openPlayer({ playerId: x.id, name, spot: s })}>{ranked && <span class="rk">{i + 1}</span>}<Face mlb={p?.[1]} />
    <span class="who"><b>{name}</b><small>{[s ? ctx.teamOf[s.teamId]?.name : p?.[1], shortDate(x.day), x.pitcher && `off ${x.pitcher}`].filter(Boolean).join(', ')}</small></span><Tiles small n={x.feet} /><small class="unit">ft</small><Icon name="go" /></button></li>; })}</ol>;

export function Longest({ ctx }) {
  const [scope, setScope] = useState('league');
  const detail = useDetail(ctx.stats);
  const rows = longest(detail, ctx.settings, scope === 'league' ? ctx.spots : null);
  return <Shell ctx={ctx} top={<Top mine title="Players" sub={ctx.league.name} />} tabs={<PlayerTabs ctx={ctx} on="longest" />}><section>
    <Seg label="Who" value={scope} onChange={setScope} options={[['league', 'Our league'], ['mlb', 'All MLB']]} />
    {!ctx.stats || detail === null ? <Loading text="Measuring dingers" /> : rows.length ? <><div class="card flush"><FarList ctx={ctx} rows={rows} ranked /></div>
      <p class="muted">{scope === 'league' ? 'Home runs that counted for a team in your league.' : 'The 50 longest home runs in the majors this season.'} Distances come in a few hours after each game.</p></>
      : <Empty title="Nothing measured yet">Distances show up a few hours after each game.</Empty>}
  </section></Shell>;
}

export function MovesPage({ ctx }) {
  return <Shell ctx={ctx} top={<Top title="All moves" sub={ctx.league.name} back />}><section>
    {ctx.isCommish ? <Btn kind="primary wide" onClick={() => go(`/l/${ctx.id}/commish/moves`)}>Make a move</Btn> : <p class="muted">Want to make a move? Your commissioner enters it.</p>}
    <MoveLog ctx={ctx} /></section></Shell>;
}

const flat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function Players({ ctx }) {
  const [type, setType] = useState('hr');
  const [scope, setScope] = useState('league');
  const [pick, setPick] = useState('total');
  const [q, setQ] = useState('');
  const { stats, spots, settings, teamOf, today } = ctx;
  const detail = useDetail(stats);
  const wrap = (x) => <Shell ctx={ctx} top={<Top mine title="Players" sub={ctx.league.name} />} tabs={<PlayerTabs ctx={ctx} on="players" />}>{x}</Shell>;
  if (!stats) return wrap(<Loading text="Loading players" />);
  const ours = scope === 'league', T = type.toUpperCase(), i = type === 'hr' ? 1 : 2, range = last30(stats, today), words = flat(q).split(/\s+/).filter(Boolean);
  const holder = new Map(spots.filter((s) => !s.droppedOn).map((s) => [s.playerId, s]));
  const ways = sorts(type, stats, today), way = ways.find((w) => w.key === pick), sort = way ? pick : 'total', min = !ours && sort === 'every' ? enoughTries(stats, today) : 0;
  let rows;
  if (ours) rows = spots.filter((s) => s.type === type).map((s) => ({ key: s.id, id: s.playerId, name: s.name, spot: s, fantasy: teamOf[s.teamId], total: spotPoints(s, stats, settings), month: spotPoints(s, stats, settings, range) }));
  else rows = Object.keys({ ...stats.events, ...(way && stats[sort]) }).map((id) => { const s = holder.get(Number(id)); return { key: id, id: Number(id), name: stats.players[id]?.[0] || s?.name || 'Unknown player', fantasy: s && teamOf[s.teamId], total: (stats.events[id] || []).reduce((a, e) => a + e[i], 0), month: countBetween(stats, id, range.since, null, range.through)[type] }; }).filter((r) => scope === 'mlb' || !r.fantasy);
  rows = rows.map((r) => { const v = r[sort] ?? sortValue(sort, r.id, type, stats, detail, today); return { ...r, v, team: { name: r.name }, by: v === null ? -Infinity : sort === 'last' ? Date.parse(v) : way?.low ? -v : v }; });
  if (!ours) rows = rows.filter((r) => r.v && (!min || splits(detail?.splits?.[r.id], type)?.tries >= min));
  const any = rows.length, count = ours ? 'Pts' : T;
  rows = rank(rows, 'by').filter((r) => words.every((w) => flat(`${r.name} ${stats.players[r.id]?.[1] || ''}`).includes(w))).slice(0, 100);
  const note = [sort === 'every' && `${type === 'hr' ? 'At-bats for each home run' : 'Trips to the plate for each hit by pitch'}, so lower is better.`, min > 1 && `Needs at least ${min} ${type === 'hr' ? 'at-bats' : 'trips'}.`, sort === 'pace' && 'Full-season total at the current rate.', sort === 'proj' && 'Assumes rookies play regularly.',
    ours && way && !['month', 'proj', 'prior'].includes(sort) && 'Counts every game, not only days on the team.'].filter(Boolean).join(' ');
  return wrap(<section>
    <input class="search" type="search" placeholder="Search players or MLB teams" aria-label="Search players" value={q} onInput={(e) => setQ(e.target.value)} />
    <Seg label="Who" value={scope} onChange={setScope} options={[['league', 'Our league'], ['free', 'Available'], ['mlb', 'All MLB']]} />
    <div class="bar"><Seg label="Stat" value={type} onChange={setType} options={[['hr', 'HR'], ['hbp', 'HBP']]} />
      <label class="sort"><span>Sort by</span><select value={sort} onChange={(e) => setPick(e.target.value)}><option value="total">{ours ? 'Points' : type === 'hr' ? 'Home runs' : 'Hit by pitch'}</option>
        {[...new Set(ways.map((w) => w.group))].map((g) => <optgroup key={g} label={g}>{ways.filter((w) => w.group === g).map((w) => <option key={w.key} value={w.key}>{w.name}</option>)}</optgroup>)}</select></label></div>
    {note && <p class="muted">{note}</p>}
    {way?.detail && detail === null ? <Loading text="Loading player details" />
      : rows.length ? <div class={way ? 'card flush sorted' : 'card flush'}><div class="cols"><span>Player</span><span>{way ? count : '30 days'}</span><span>{way ? way.head : count}</span><span class="go-gap" /></div><ol class="list">{rows.map((r) => <li key={r.key}><button type="button" class={'prow tap' + (r.spot?.droppedOn ? ' dropped' : '')} onClick={() => ctx.openPlayer({ playerId: r.id, name: r.name, spot: r.spot })}>
        <span class="rk">{r.v === null ? '' : r.rank}</span><Face mlb={stats.players[r.id]?.[1]} /><span class="who"><b>{r.name}</b><small>{[stats.players[r.id]?.[1], r.fantasy?.name || (scope === 'mlb' && 'Available'), r.spot?.droppedOn && 'dropped'].filter(Boolean).join(', ')}</small></span><span class="num">{way ? r.total : r.month}</span><Tiles small n={r.v === null ? '–' : sort === 'last' ? shortDate(r.v) : sort === 'every' ? r.v.toFixed(1) : r.v} /><Icon name="go" /></button></li>)}</ol></div>
      : any ? <Empty title="No players found">Check the spelling, or try just a last name.</Empty>
      : ours ? <Empty title="Nobody drafted yet">Players show up here once the draft starts.</Empty>
      : <Empty title="Nothing to rank yet">{sort === 'total' ? 'Leaders show up after Opening Day. Until then, try sorting by last season.' : 'Try another way to sort, or check back after more games.'}</Empty>}
  </section>);
}

export function Recent({ ctx }) {
  const { stats, settings, teams, spots, today, games, league } = ctx;
  const top = <Top mine title="Scores" sub={ctx.live ? <span class="live">Games in progress</span> : league.name} />;
  const past = stats && today > stats.seasonEnd;
  const [span, setSpan] = useState('today');
  if (!stats) return <Shell ctx={ctx} top={top}><Loading text="Loading recent games" /></Shell>;
  if (today < stats.seasonStart) return <Shell ctx={ctx} top={top}><Empty title="No first pitch yet">The {league.season} season starts {shortDate(stats.seasonStart)}.</Empty></Shell>;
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
  const { lineup } = settings, [look, setLook] = useState('list');
  const row1 = (s) => <li key={s.id}><button type="button" class={'prow tap' + (s.droppedOn ? ' dropped' : '')} onClick={() => openSpot(s)}>{lineup && <span class="rk">{placeName(placeOf(s))}</span>}<Face mlb={stats?.players[s.playerId]?.[1]} /><span class="who"><b>{s.name}</b><small>{[(stats?.players[s.playerId] || []).slice(1).filter(Boolean).join(', '), s.addedOn && `added ${shortDate(s.addedOn)}`, s.droppedOn && `dropped ${shortDate(s.droppedOn)}`].filter(Boolean).join(', ')}</small></span><span class="num">{s.month}</span><Tiles small n={s.pts} /><Icon name="go" /></button></li>;
  const openSpot = (s) => ctx.openPlayer({ playerId: s.playerId, name: s.name, spot: s });
  const at = (p) => mine.filter((s) => placeOf(s) === p), openAt = (p) => Math.max(0, roomFor(settings, p) - at(p).filter((s) => !s.droppedOn).length);
  const heads = <div class="cols"><span>Player</span><span>30 days</span><span>Pts</span><span class="go-gap" /></div>;
  const group = (p, label) => (at(p).length > 0 || openAt(p) > 0) && <Card title={label}>{at(p).length > 0 && heads}<ul class="list roster">{at(p).map(row1)}
    {openAt(p) > 0 && <li class="prow open">{plural(openAt(p), 'open spot')}</li>}</ul></Card>;
  const used = moves.filter((m) => m.teamId === team.id).length, left = Math.max(0, settings.maxMoves - used), closed = settings.moveDeadline && today > settings.moveDeadline;
  const view = ['stats', 'moves'].includes(sub) ? sub : 'roster', canEdit = team.id === myTeam?.id || isCommish;
  return <Shell ctx={ctx} top={<Top title={team.name} back={team.id !== myTeam?.id} left={<Badge team={team} size="lg" />} sub={`${team.owner || 'No owner yet'}${spots.length ? `, ${ordinal(row.rank)} of ${teams.length}` : ''}`} right={<div class="score"><Tiles n={row.points} /><small>points</small></div>} />}
    tabs={<Tabs label="Team" on={view} items={[['roster', 'Roster'], ['stats', 'Stats'], ['moves', 'Moves']].map(([k, t]) => [k, t, `#/l/${id}/team/${team.id}/${k}`])} />}><section>
    {view === 'roster' && <>
      <div class="bar"><p>{closed ? `Moves closed ${shortDate(settings.moveDeadline)}` : `${plural(left, 'move')} left${settings.moveDeadline ? `, until ${shortDate(settings.moveDeadline)}` : ''}`}</p>{canEdit && <Btn onClick={() => setEdit(true)}>Edit team</Btn>}{isCommish && spots.length > 0 && <Btn kind="primary" onClick={() => go(`/l/${id}/commish/moves/${team.id}`)}>Make a move</Btn>}</div>
      {row.adj !== 0 && <p class="note">Includes a {signed(row.adj)} commissioner adjustment{team.adjustNote ? ` (${team.adjustNote})` : ''}.</p>}
      {!lineup ? <>{group('hr', 'Home runs')}{group('hbp', 'Hit by pitch')}</> : <>
        {canStand(settings, mine) && <Seg label="Show lineup as" value={look} onChange={setLook} options={[['list', 'List'], ['field', 'Field']]} />}
        {look === 'field' && canStand(settings, mine) ? <><Diamond settings={settings} spots={mine} stats={stats} onOpen={openSpot} />{mine.some((s) => s.droppedOn) && <p class="muted">Dropped players are in the list. Their points still count.</p>}</>
          : <Card title="Lineup">{heads}<ul class="list roster">{[...SPOTS, 'hbp'].map((p) => <>{at(p).map(row1)}{Array.from({ length: openAt(p) }, (_, i) => <li key={p + i} class="prow open"><span class="rk">{placeName(p)}</span>Open spot</li>)}</>)}</ul></Card>}</>}</>}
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
  const T = type.toUpperCase(), team = s && teamOf[s.teamId]?.name, [all, setAll] = useState(false);
  // One line per home run when we know the details, otherwise one line per day.
  const lines = log.flatMap(([d, h, b]) => { const how = (detail?.hr?.[playerId] || []).filter((x) => x[0] === d); return [
    ...(how.length === h ? how.map((x) => [d, ['HR', [x[1] && `${x[1]} ft`, x[4] && `off ${x[4]}`].filter(Boolean).join(' ')].filter(Boolean).join(', ')]) : h ? [[d, h > 1 ? `${h} HR` : 'HR']] : []),
    ...(b ? [[d, b > 1 ? `${b} HBP` : 'HBP']] : [])]; });
  const facts = [
    f?.total > 0 && !f.over && f.pace !== null && ['On pace for', `${f.pace} ${T}`],
    cut?.every && [`${type === 'hr' ? 'At-bats' : 'Trips'} per ${T}`, cut.every],
    f?.last && [`Last ${T}`, shortDate(f.last)],
    f?.wait > 0 && [`Longest wait between ${T}s`, plural(f.wait, 'day')],
    proj && [proj[2] !== undefined ? 'Projected as a regular' : 'Projected', `${proj[i - 1]} ${T}`],
    ['Last season', `${prior[i - 1]} ${T}`]].filter(Boolean);
  return <Sheet title={p?.[0] || name} onClose={onClose} sub={<>{p?.slice(1).filter(Boolean).join(', ')}<br />{!s ? 'Available' : s.droppedOn ? `Was on ${team} until ${shortDate(s.droppedOn)}` : team + (s.addedOn ? ` since ${shortDate(s.addedOn)}` : '')}</>} art={<Face mlb={p?.[1]} size="xl" />}>
    <div class="stats brief"><div><Tiles n={tot.hr} /><small>HR</small></div><div><Tiles n={tot.hbp} /><small>HBP</small></div><div><Tiles n={month} /><small>30 days</small></div>{s && <div><Tiles n={spotPoints(s, stats, settings)} /><small>Points</small></div>}</div>
    <dl class="facts card">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {cut?.n > 0 && <div class="card halves"><Split a={['Home', cut.h.n]} b={['Away', cut.a.n]} /><Split a={['Off lefties', cut.vl.n]} b={['Off righties', cut.vr.n]} /></div>}
    {log.length > 0 && stats && <Card title={`${T} by month`}><Bars label="By month" rows={byMonth(log.map((e) => [e[0], e[i]]), stats, today)} /></Card>}
    {lines.length > 0 && <Card title="Game log"><ul class="list log">{(all ? lines : lines.slice(0, 5)).map(([d, what], n) => <li key={n}><span>{shortDate(d)}</span><span>{what}</span>{s && !counts(d) && <small>Not on team</small>}</li>)}</ul>
      {!all && lines.length > 5 && <button type="button" class="more" onClick={() => setAll(true)}>Show all {lines.length}</button>}</Card>}
  </Sheet>;
}

const Split = ({ a, b }) => <p><span>{a[0]}</span><b>{a[1]}</b><span class="split" aria-hidden="true">{a[1] > 0 && <i style={{ flex: a[1] }} />}{b[1] > 0 && <i class="b" style={{ flex: b[1] }} />}</span><b>{b[1]}</b><span>{b[0]}</span></p>;
