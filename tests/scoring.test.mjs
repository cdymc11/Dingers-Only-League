import test from 'node:test';
import assert from 'node:assert/strict';
import { rosterOrder, losingText, ordinal, DEFAULT_SETTINGS, spotCount, standings, teamTotal, buildOrder, history, projectSpot, last30, latest, byMonth, clash } from '../src/lib/scoring.js';
import { FULL, homeSpot, lineupSize, lineupText, placeFor, places, plays, roomFor } from '../src/lib/lineup.js';
import { LOGOS, LOGO_KEYS, logoOf, freeLogo } from '../src/lib/logos.js';
import { chooseAuto, clockText } from '../src/lib/draft.js';
import { projectAll } from '../src/lib/projections.js';
import { enoughTries, form, longest, sorts, sortValue, splits } from '../src/lib/insights.js';
import { applyDay, applyHomers, homersFromPlays, mergeDay, eventsFromBox, baseballToday, fetchDay } from '../src/lib/mlb.js';

const S = { ...DEFAULT_SETTINGS };
const stats = { seasonStart: '2027-04-01', seasonEnd: '2027-09-28', prior: { 1: [40, 2] }, events: {
  1: [['2027-04-01', 1, 0], ['2027-06-10', 2, 1], ['2027-07-01', 1, 0]],
  2: [['2027-05-01', 5, 0], ['2027-06-10', 1, 0], ['2027-08-01', 3, 0]],
  3: [['2027-05-05', 1, 1], ['2027-05-06', 0, 2]],
} };
const spot = (playerId, teamId, type = 'hr', x = {}) => ({ playerId, teamId, type, addedOn: null, droppedOn: null, ...x });

test('dropped player freezes; added player starts from zero on the move date', () => {
  const out = spot(1, 'a', 'hr', { droppedOn: '2027-06-10' });
  const inn = spot(2, 'a', 'hr', { addedOn: '2027-06-10' });
  assert.equal(spotCount(out, stats, S), 1);
  assert.equal(spotCount(inn, stats, S), 4);
  const later = mergeDay(stats, '2027-09-01', { 1: [9, 0] });
  assert.equal(spotCount(out, later, S), 1);
});
test('full lineup: who can play where, and what is left', () => {
  const L = { ...S, hrSlots: 9, lineup: FULL };
  assert.deepEqual(['C', 'LF', 'CF', 'RF', 'OF', 'TWP', '', 'P'].map(homeSpot), ['C', 'OF', 'OF', 'OF', 'OF', 'DH', 'DH', null]);
  assert.deepEqual([plays('SS', 'SS'), plays('SS', '2B'), plays('SS', 'DH'), plays('SS', 'hbp'), plays('P', 'DH'), plays('P', 'hbp'), plays('P', 'hr')], [true, false, true, true, false, false, true]);
  assert.equal(lineupText(L), 'C, 1B, 2B, 3B, SS, 3 OF, DH, HBP');
  assert.deepEqual([lineupSize(FULL), places(S), roomFor(S, 'hr'), roomFor(L, 'OF'), roomFor(L, 'hr')], [9, ['hr', 'hbp'], 7, 3, 0]);
  const left = (full) => (p) => (full.includes(p) ? 0 : 1);
  assert.deepEqual([placeFor(L, 'hr', 'SS', left([])), placeFor(L, 'hr', 'SS', left(['SS'])), placeFor(L, 'hr', 'SS', left(['SS', 'DH'])), placeFor(L, 'hr', null, left([])), placeFor(S, 'hr', 'SS', left([])), placeFor(L, 'hbp', 'SS', left(['hbp']))], ['SS', 'DH', null, null, 'hr', null]);
});
test('full lineup auto-pick: follows the queue, fits an open position, skips pitchers', () => {
  const st = { players: { 1: ['Short1', '', 'SS'], 2: ['Short2', '', 'SS'], 3: ['Catch', '', 'C'], 4: ['Arm', '', 'P'], 5: ['Short3', '', 'SS'] }, prior: {}, proj: { 1: [40, 1], 2: [35, 2], 3: [20, 9], 4: [50, 50], 5: [30, 3] } };
  const L = { hrSlots: 3, hbpSlots: 1, lineup: { C: 1, SS: 1, DH: 1 } };
  const go = (counts, taken, queue = []) => { const r = chooseAuto({ stats: st, taken: new Set(taken), queue, draft: { counts }, settings: L, teamId: 't' }); return r && `${r.player.name}/${r.place}`; };
  assert.equal(go({}, []), 'Short1/SS');
  assert.equal(go({ t_SS: 1 }, [1]), 'Short2/DH');
  assert.equal(go({ t_SS: 1, t_DH: 1 }, [1, 2]), 'Catch/C', 'third shortstop has no spot');
  assert.equal(go({ t_SS: 1, t_DH: 1, t_C: 1 }, [1, 2, 3]), 'Short3/hbp');
  assert.equal(go({ t_SS: 1, t_DH: 1 }, [1, 2], [{ id: 5, name: 'Short3', type: 'hr', slot: 'SS' }, { id: 3, name: 'Catch', type: 'hr' }]), 'Catch/C', 'queue skips someone who no longer fits');
});
test('one player, two teams: every homer counts once, for whoever had the player that day', () => {
  const run = (...spots) => spots.map((x) => spotCount(x, stats, S)), t1 = spot(1, 'a', 'hr', { droppedOn: '2027-06-10' });
  assert.deepEqual(run(t1, spot(1, 'b', 'hr', { addedOn: '2027-06-10' })), [1, 3], 'the day of the move belongs to the new team');
  assert.deepEqual(run(t1, spot(1, 'b', 'hr', { addedOn: '2027-06-20' })), [1, 1], 'homers with nobody count for nobody');
  assert.deepEqual(run(t1, spot(1, 'b', 'hr', { addedOn: '2027-06-10', droppedOn: '2027-07-01' }), spot(1, 'a', 'hr', { addedOn: '2027-07-01' })), [1, 2, 1], 'back to the first team');
});
test('overlapping stints are caught', () => {
  const t1 = spot(1, 'a', 'hr', { droppedOn: '2027-06-10' }), t2 = spot(1, 'b', 'hr', { addedOn: '2027-06-10', droppedOn: '2027-07-01' });
  assert.equal(clash([t1], 1, '2027-06-10'), null, 'same-day switch');
  assert.equal(clash([t1], 1, '2027-06-09'), t1, 'pickup dated too early');
  assert.equal(clash([t1], 1, null), t1, 'added from the start of the season');
  assert.equal(clash([t1, t2], 1, null), t2, 'names the latest team');
  assert.equal(clash([t1], 2, null), null, 'other players do not matter');
  assert.equal(clash([spot(1, 'a', 'hr', { addedOn: '2027-06-10', droppedOn: '2027-06-10' })], 1, null), null, 'a stint with no days in it');
});
test('HR players score only HR, HBP players only HBP', () => {
  assert.deepEqual(teamTotal({ id: 'a' }, [spot(1, 'a'), spot(3, 'a', 'hbp')], stats, S), { hr: 4, hbp: 3, adj: 0, points: 7 });
});
test('custom scoring, start date and adjustment', () => {
  const s = { ...S, hrPts: 2, hbpPts: 0.5, startDate: '2027-05-06' };
  assert.equal(teamTotal({ id: 'a', adjustment: -1 }, [spot(1, 'a'), spot(3, 'a', 'hbp')], stats, s).points, 6);
});
test('first wins, second and last lose, ties share a rank', () => {
  const T = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
  const r = standings(T.map((t, i) => ({ ...t, adjustment: [9, 5, 5, 1][i] })), [], stats, S);
  assert.deepEqual(r.map((x) => [x.rank, x.status]), [[1, 'win'], [2, 'lose'], [2, 'lose'], [4, 'lose']]);
  assert.ok(standings(T, [], stats, S).every((x) => x.status === null));
});
test('history ends at the standings total', () => {
  const sp = [spot(1, 'a', 'hr', { droppedOn: '2027-06-10' }), spot(2, 'a', 'hr', { addedOn: '2027-06-10' })];
  const h = history([{ id: 'a', name: 'a' }], sp, stats, S, '2027-04-01', '2027-09-28');
  assert.equal(h.series[0].values.at(-1), teamTotal({ id: 'a' }, sp, stats, S).points);
});
test('projection starts at last year and ends at the real total', () => {
  assert.equal(Math.round(projectSpot(spot(1, 'a'), { ...stats, events: {} }, S, '2027-03-01')), 40);
  assert.equal(projectSpot(spot(1, 'a'), stats, S, '2027-09-28'), 4);
});
test('snake order', () => assert.deepEqual(buildOrder(['a', 'b', 'c'], 2), ['a', 'b', 'c', 'c', 'b', 'a']));
test('re-reading a day replaces it', () => {
  const twice = mergeDay(mergeDay(stats, '2027-06-10', { 1: [1, 0] }), '2027-06-10', { 1: [1, 0] });
  assert.equal(spotCount(spot(1, 'a'), twice, S), 3);
  assert.equal(spotCount(spot(2, 'a'), twice, S), 8);
});
test('box score and day rollover', () => {
  const box = { teams: { away: { players: { ID7: { person: { id: 7 }, stats: { batting: { homeRuns: 2, hitByPitch: 1 } } }, ID8: { person: { id: 8 }, stats: {} } } }, home: {} } };
  assert.deepEqual(eventsFromBox(box), [[7, 2, 1]]);
  assert.equal(baseballToday(Date.parse('2027-07-02T07:00:00Z')), '2027-07-01');
  assert.equal(baseballToday(Date.parse('2027-07-02T12:00:00Z')), '2027-07-02');
});
test('doubleheaders add up; resumed and postponed games are not double counted', async () => {
  const tm = (a) => ({ team: { abbreviation: a }, score: 1 });
  const g = (gamePk, o = {}) => ({ gamePk, gameType: 'R', officialDate: '2027-05-02', gameDate: '2027-05-02T18:00Z', status: { abstractGameState: 'Final', detailedState: 'Final' }, teams: { away: tm('NYY'), home: tm('BOS') }, ...o });
  const real = globalThis.fetch;
  globalThis.fetch = async (u) => ({ ok: true, json: async () => u.includes('schedule')
    ? { dates: [{ games: [g(1), g(2), g(2), g(3, { officialDate: '2027-05-01' }), g(4, { status: { abstractGameState: 'Final', detailedState: 'Postponed' } }), g(5, { gameType: 'A' })] }] }
    : { teams: { away: { players: { a: { person: { id: 7 }, stats: { batting: { homeRuns: 1 } } } } }, home: {} } } });
  try {
    const r = await fetchDay('2027-05-02');
    assert.deepEqual(r.events, { 7: [2, 0] });
    assert.deepEqual(r.resumedFrom, ['2027-05-01']);
  } finally { globalThis.fetch = real; }
});
test('an empty feed never erases points', () => {
  assert.equal(applyDay(stats, { day: '2027-06-10', games: [], events: {} }), stats);
});
test('auto-pick: queue first, skipping taken players and full slots, then best likely projection', () => {
  const st = { players: { 1: ['Star'], 2: ['Rookie'], 3: ['Plunk'] }, prior: {}, proj: { 1: [30, 1], 2: [35, 2, 0.4], 3: [5, 20] } };
  const base = { stats: st, taken: new Set(), settings: { hrSlots: 1, hbpSlots: 1 }, teamId: 't', draft: { counts: {} } };
  const name = (x) => { const r = chooseAuto({ ...base, ...x }); return r.player.name + '/' + r.place; };
  assert.equal(name({}), 'Star/hr');
  assert.equal(name({ queue: [{ id: 1, name: 'Star', type: 'hr' }, { id: 2, name: 'Rookie', type: 'hr' }], taken: new Set([1]) }), 'Rookie/hr');
  assert.equal(name({ draft: { counts: { t_hr: 1 } }, queue: [{ id: 1, name: 'Star', type: 'hr' }] }), 'Plunk/hbp');
  assert.equal(clockText(89200), '1:30'); assert.equal(clockText(3600e3 + 5000), '1:00:05');
});
test('projections: rookies use the minors, unknowns get average, pitchers none', () => {
  const s = (pa, hr, hbp, age) => ({ pa, hr, hbp, age });
  const hist = { 1: { 1: { 1: s(650, 45, 5, 28) }, 11: { 2: s(500, 35, 5, 23), 5: s(500, 4, 5, 23) } }, 2: { 1: { 1: s(650, 40, 5, 27) } }, 3: {} };
  const p = projectAll(hist, { 1: ['Vet', '', 'DH'], 2: ['Masher', '', '1B'], 3: ['Ace', '', 'P'], 4: ['Import', '', 'OF'], 5: ['Slap', '', '2B'] });
  assert.ok(p[1][0] > 25 && p[1].length === 2);
  assert.ok(p[2][0] > p[4][0] && p[4][0] > p[5][0] && p[2].length === 3);
  assert.equal(p[4][0], 12); assert.equal(p[3], undefined);
});
test('any place can lose, including first; last follows the league size; ties share places', () => {
  const run = (pts, x) => standings(pts.map((p, i) => ({ id: String(i), name: 't' + i, adjustment: p })), [], stats, { ...S, ...x }).map((r) => (r.status || '-')[0]).join('');
  assert.equal(run([9, 7, 5, 3, 1], {}), 'wl--l');
  assert.equal(run([9, 7, 5, 3, 1], { loseSecond: false }), 'w---l');
  assert.equal(run([9, 7, 5, 3, 1], { losePlaces: [3, 4], loseLast: false }), 'w-ll-');
  assert.equal(run([9, 7, 5, 3, 1], { losePlaces: [1], loseLast: false }), 'l----');
  assert.equal(run([9, 7, 5, 3, 1], { losePlaces: [], loseLast: false }), 'w----');
  assert.equal(run([9, 7, 7, 3, 1], { losePlaces: [3], loseLast: false }), 'wll--');
  assert.equal(run([9, 9, 7, 3, 1], { losePlaces: [2], loseLast: false }), 'ww---');
  assert.equal(run([9, 7, 5], { losePlaces: [3, 6], loseLast: false }), 'w--');
  assert.equal(losingText({ losePlaces: [3, 2], loseLast: true }, 8), '2nd, 3rd and last'); assert.equal(losingText({ losePlaces: [], loseLast: false }, 8), 'None');
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th']);
});
test('roster order: draft order, then additions oldest first, dropped players keep their place', () => {
  const s = (name, playerId, pickNo, x = {}) => ({ name, playerId, teamId: 't', pickNo, addedOn: null, droppedOn: null, ...x });
  const mv = (id, date, createdAt) => ({ teamId: 't', date, createdAt, in: { id } });
  const order = (spots, moves = []) => rosterOrder(spots, moves).map((x) => x.name).join('');
  assert.equal(order([s('C', 3, 17), s('A', 1, 0), s('B', 2, 9)]), 'ABC', 'pick 0 is first');
  assert.equal(order([s('N', 9, null, { addedOn: '2026-07-31' }), s('B', 2, 9), s('A', 1, 0, { droppedOn: '2026-07-31' })], [mv(9, '2026-07-31', 5)]), 'ABN');
  // Two swaps on one day, then the first new player is swapped out again.
  assert.equal(order([s('Y', 8, null, { addedOn: '2026-07-31' }), s('X', 9, null, { addedOn: '2026-07-31', droppedOn: '2026-08-02' }), s('A', 1, 4), s('Z', 7, null, { addedOn: '2026-08-02' })],
    [mv(7, '2026-08-02', 30), mv(8, '2026-07-31', 20), mv(9, '2026-07-31', 10)]), 'AXYZ');
  // Rosters typed in by the commissioner go in the order they were entered; older ones by name.
  assert.equal(order([s('P', 5, null, { at: 200 }), s('Q', 6, null, { at: 100 }), s('A', 1, 3)]), 'AQP');
  assert.equal(order([s('D', 5, null), s('C', 6, null)]), 'CD');
});

test('last 30 days ends today, or with the season', () => {
  assert.deepEqual(last30(stats, '2027-07-30'), { since: '2027-07-01', through: '2027-07-30' });
  assert.equal(last30(stats, '2027-12-01').through, '2027-09-28');
});

test('latest dingers: only the right stat, only while on the team, newest first', () => {
  const l = latest([spot(1, 'a'), spot(2, 'a', 'hr', { addedOn: '2027-06-01', droppedOn: '2027-08-01' }), spot(3, 'b', 'hbp')], stats, { ...S, hrPts: 2 });
  assert.deepEqual(l.map((x) => [x.spot.playerId, x.day, x.n, x.total, x.points]), [[1, '2027-07-01', 1, 4, 2], [1, '2027-06-10', 2, 3, 4], [2, '2027-06-10', 1, 6, 2], [3, '2027-05-06', 2, 3, 2], [3, '2027-05-05', 1, 1, 1], [1, '2027-04-01', 1, 1, 2]]);
});

test('months: March joins April, future months stay out', () => {
  const s = { seasonStart: '2027-03-25', seasonEnd: '2027-09-28' }, days = [['2027-03-26', 1], ['2027-04-02', 2], ['2027-06-10', 3]];
  assert.deepEqual(byMonth(days, s, '2027-06-15'), [{ label: 'Mar/Apr', n: 3 }, { label: 'May', n: 0 }, { label: 'Jun', n: 3 }]);
  assert.equal(byMonth(days, s, '2027-12-01').at(-1).label, 'Sep');
});

test('logos: enough for the biggest league, saveable, and old emoji still show', () => {
  assert(LOGO_KEYS.length >= 20);
  for (const [k, [name, color]] of Object.entries(LOGOS)) { assert(k.length <= 16 && name); assert.match(color, /^#[0-9a-f]{6}$/); }
  assert.equal(logoOf('🚀'), 'rocket'); assert(LOGOS[logoOf('anything')]);
  assert.equal(freeLogo([{ emblem: 'moon' }, { emblem: 'velo' }]), 'gone');
});

test('pace, days since and longest wait', () => {
  const st = { seasonStart: '2027-04-01', seasonEnd: '2027-09-27' }; // 180 days
  const ev = [['2027-04-10', 1, 0], ['2027-05-10', 2, 0], ['2027-05-12', 0, 1]];
  assert.deepEqual(form(ev, 'hr', st, '2027-05-30'), { total: 3, over: false, pace: 9, since: 20, last: '2027-05-10', wait: 30, multi: 1 });
  assert.equal(form(ev, 'hr', st, '2027-04-12').pace, null, 'too early');
  assert.equal(form(ev, 'hr', st, '2027-07-10').wait, 61, 'a drought still going counts');
  const done = form(ev, 'hr', st, '2027-12-01');
  assert.deepEqual([done.over, done.pace, done.since], [true, null, 140]);
  assert.deepEqual([form([], 'hr', st, '2027-05-30').total, form([], 'hr', st, '2027-05-30').since], [0, null]);
});
test('splits: HR rate uses at-bats, HBP rate uses plate appearances', () => {
  const row = { h: [110, 100, 10, 2], a: [90, 80, 0, 0], vl: [50, 40, 4, 2], vr: [150, 140, 6, 0] };
  assert.deepEqual(splits(row, 'hr').h, { n: 10, tries: 100, every: 10 });
  assert.equal(splits(row, 'hr').a.every, null);
  assert.equal(splits(row, 'hr').every, 18);
  assert.equal(splits(row, 'hbp').every, 100);
  assert.equal(splits({ h: [5, 4, 1, 0] }, 'hr').n, 1);
  assert.equal(splits(undefined, 'hr'), null);
});
test('home run details: read from plays, corrected by day, and longest only counts time on the team', () => {
  const play = (id, eventType, hitData) => ({ result: { eventType }, about: { inning: 3 }, matchup: { batter: { id }, pitcher: { fullName: 'P' } }, playEvents: [{ details: {} }, { details: { type: { description: 'Slider' } }, hitData }, { details: {} }] });
  assert.deepEqual(homersFromPlays({ allPlays: [play(1, 'home_run', { totalDistance: 412.4, launchSpeed: 107.6 }), play(2, 'single', {}), play(3, 'home_run', { totalDistance: 17 })] }), [[1, 412, 108, 'Slider', 'P', 3], [3, null, null, 'Slider', 'P', 3]]);
  let d = { hr: { 1: [['2027-04-01', 400, 100, '', '', 1], ['2027-06-10', 450, 100, '', '', 1]] } };
  assert.equal(applyHomers(d, { day: '2027-06-10', games: [], homers: {} }), d, 'an empty day changes nothing');
  assert.equal(longest(d, S, null)[0].feet, 450);
  assert.deepEqual(longest(d, S, [spot(1, 'a', 'hr', { droppedOn: '2027-06-10' })]).map((x) => x.feet), [400]);
  d = applyHomers(d, { day: '2027-06-10', games: [1], homers: { 1: [['2027-06-10', 455, 101, '', '', 1]] } });
  assert.deepEqual(d.hr[1].map((h) => h[1]), [400, 455]);
});

test('player sorts match the player card', () => {
  const st = { season: 2027, seasonStart: '2027-04-01', seasonEnd: '2027-09-30', events: { 1: [['2027-04-05', 2, 0], ['2027-05-10', 1, 1]] }, prior: { 1: [40, 3], 2: [22, 1] }, proj: { 1: [35, 2] } };
  const det = { hr: { 1: [['2027-04-05', 401], ['2027-04-05', 455], ['2027-05-10', null]] }, splits: { 1: { h: [30, 20, 2, 0], a: [20, 10, 1, 1], vl: [10, 6, 0, 0], vr: [40, 24, 3, 1] } } };
  const v = (key, id = 1, type = 'hr') => sortValue(key, id, type, st, det, '2027-05-30');
  assert.deepEqual(['every', 'last', 'multi', 'far', 'h', 'a', 'vl', 'vr', 'proj', 'prior'].map((k) => v(k)), [10, '2027-05-10', 1, 455, 2, 1, 0, 3, 35, 40]);
  assert.equal(v('pace'), form(st.events[1], 'hr', st, '2027-05-30').pace);
  assert.deepEqual([v('every', 1, 'hbp'), v('prior', 2), v('proj', 2), v('every', 2), v('far', 2), v('last', 2), v('h', 2)], [50, 22, null, null, null, null, null], 'blank, not zero, when unknown');
  const keys = (t, d) => sorts(t, st, d).map((w) => w.key);
  assert(keys('hr', '2027-05-30').includes('pace') && !keys('hr', '2027-04-03').includes('pace') && !keys('hr', '2027-12-01').includes('pace'), 'pace only midseason');
  assert(!keys('hbp', '2027-05-30').includes('far'));
  assert.deepEqual([keys('hr', '2027-05-30').filter((k) => ['Apr', 'May', 'Jun'].includes(k)), v('Apr'), v('May'), v('May', 1, 'hbp'), v('May', 2)], [['Apr', 'May'], 2, 1, 1, 0], 'months so far');
  assert(!sorts('hr', st, '2027-03-01').some((w) => w.group === 'By month'), 'no months before Opening Day');
  assert.deepEqual([splits(det.splits[1], 'hr').tries, splits(det.splits[1], 'hbp').tries], [30, 50]);
  assert.deepEqual([enoughTries(st, '2027-04-10'), enoughTries(st, '2027-12-01')], [10, 183]);
});
