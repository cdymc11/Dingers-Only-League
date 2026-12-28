import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, spotCount, standings, teamTotal, buildOrder, history, projectSpot } from '../src/lib/scoring.js';
import { applyDay, mergeDay, eventsFromBox, baseballToday, fetchDay } from '../src/lib/mlb.js';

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
