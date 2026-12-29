import test, { before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails as no, assertSucceeds as yes } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, writeBatch, serverTimestamp, Timestamp } from 'firebase/firestore';

let env;
const as = (u) => env.authenticatedContext(u).firestore();
const D = (db, ...p) => doc(db, 'leagues', 'L', ...p);
const settings = { hrSlots: 1, hbpSlots: 1 };
const member = (name, x = {}) => ({ name, teamId: null, code: 'CODE22', joinedAt: 1, ...x });

before(async () => { env = await initializeTestEnvironment({ projectId: 'demo-dingers', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
after(() => env.cleanup());

async function create(uid, id = 'L', code = 'CODE22') {
  const db = as(uid); const b = writeBatch(db);
  b.set(doc(db, 'leagues', id), { name: 'Test', ownerUid: uid, inviteCode: code, settings });
  b.set(doc(db, 'leagues', id, 'members', uid), member(uid, { code }));
  b.set(doc(db, 'invites', code), { leagueId: id, name: 'Test' });
  b.set(doc(db, 'leagues', id, 'draft', 'state'), { status: 'setup', current: 0, order: [], counts: {} });
  for (const t of ['t1', 't2']) b.set(doc(db, 'leagues', id, 'teams', t), { name: t, ownerUid: null, ownerName: '', emblem: '⚾', color: '#112233' });
  return b.commit();
}
const claim = (uid, t) => { const db = as(uid), b = writeBatch(db); b.update(D(db, 'teams', t), { ownerUid: uid, ownerName: uid }); b.update(D(db, 'members', uid), { teamId: t }); return b.commit(); };
function pick(uid, { pid, type = 'hr', n, team, done = false, counts, spot = {}, state = {} }) {
  const db = as(uid), b = writeBatch(db), id = 'p' + pid;
  b.set(D(db, 'players', id), { playerId: pid, name: 'X', teamId: team, type, pickNo: n, addedOn: null, droppedOn: null, ...spot });
  b.update(D(db, 'draft', 'state'), { current: n + 1, lastPick: id, status: done ? 'done' : 'active', counts, ...state });
  return b.commit();
}

beforeEach(async () => {
  await env.clearFirestore();
  await yes(create('boss'));
  for (const u of ['amy', 'bob']) await yes(setDoc(D(as(u), 'members', u), member(u)));
  await yes(claim('amy', 't1')); await yes(claim('bob', 't2'));
});
const startDraft = () => updateDoc(D(as('boss'), 'draft', 'state'), { status: 'active', order: ['t1', 't2', 't2', 't1'] });

test('outsiders see nothing; codes cannot be listed', async () => {
  const x = as('eve');
  await no(getDoc(D(x))); await no(getDocs(collection(x, 'leagues'))); await no(getDocs(collection(x, 'leagues', 'L', 'members')));
  await no(getDocs(collection(x, 'invites'))); await yes(getDoc(doc(x, 'invites', 'CODE22')));
  await no(getDoc(doc(env.unauthenticatedContext().firestore(), 'invites', 'CODE22')));
  await no(getDoc(doc(x, 'users', 'amy', 'leagues', 'L')));
});
test('joining needs a real code, for yourself, without grabbing a team', async () => {
  const x = as('eve');
  await no(setDoc(D(x, 'members', 'eve'), member('eve', { code: 'WRONG2' })));
  await no(setDoc(D(x, 'members', 'eve'), member('eve', { teamId: 't1' })));
  await no(setDoc(D(x, 'members', 'zed'), member('zed')));
  await yes(create('eve', 'M', 'EVE222'));
  await no(setDoc(D(x, 'members', 'eve'), member('eve', { code: 'EVE222' })));
  await yes(setDoc(D(x, 'members', 'eve'), member('eve')));
});
test('invite codes cannot be hijacked or forged', async () => {
  await no(setDoc(doc(as('amy'), 'invites', 'CODE22'), { leagueId: 'L' }));
  await no(setDoc(doc(as('amy'), 'invites', 'NEW222'), { leagueId: 'L' }));
  await no(deleteDoc(doc(as('amy'), 'invites', 'CODE22')));
});
test('one team each, and no taking a claimed team', async () => {
  await yes(setDoc(D(as('eve'), 'members', 'eve'), member('eve')));
  await no(claim('eve', 't1'));
  await yes(setDoc(D(as('boss'), 'teams', 't3'), { name: 't3', ownerUid: null, ownerName: '', emblem: 'x', color: '#112233' }));
  await no(claim('amy', 't3'));
  await no(updateDoc(D(as('eve'), 'teams', 't3'), { ownerUid: 'eve', ownerName: 'eve' }));
  await yes(claim('eve', 't3'));
});
test('members cannot change scores, settings, rosters or other teams', async () => {
  const x = as('amy');
  await no(updateDoc(D(x), { settings: { hrSlots: 99 } })); await no(updateDoc(D(x), { ownerUid: 'amy' }));
  await no(updateDoc(D(x, 'teams', 't1'), { adjustment: 50 })); await no(updateDoc(D(x, 'teams', 't2'), { name: 'lol' }));
  await yes(updateDoc(D(x, 'teams', 't1'), { name: 'Amy FC' }));
  await no(setDoc(D(x, 'moves', 'm'), { a: 1 })); await no(deleteDoc(D(x, 'members', 'bob')));
  await no(setDoc(D(x, 'players', 'p1'), { playerId: 1, name: 'X', teamId: 't1', type: 'hr', pickNo: 0, addedOn: null, droppedOn: null }));
  await no(updateDoc(D(x, 'draft', 'state'), { status: 'active' }));
});
test('commissioner can do all of that, and hand over only to a member', async () => {
  const x = as('boss');
  await yes(updateDoc(D(x), { settings: { hrSlots: 5, hbpSlots: 2 } })); await yes(updateDoc(D(x, 'teams', 't1'), { adjustment: 5 }));
  await no(updateDoc(D(x), { ownerUid: 'eve' })); await yes(updateDoc(D(x), { ownerUid: 'amy' }));
  await no(updateDoc(D(x), { name: 'mine again' })); await yes(updateDoc(D(as('amy')), { name: 'Amys' }));
});
test('leaving frees the team', async () => {
  const x = as('amy');
  await no(updateDoc(D(x, 'members', 'amy'), { teamId: null })); await no(deleteDoc(D(x, 'members', 'amy')));
  const b = writeBatch(x); b.update(D(x, 'teams', 't1'), { ownerUid: null, ownerName: '' }); b.delete(D(x, 'members', 'amy'));
  await yes(b.commit()); await no(getDoc(D(x)));
});
test('draft: right team, right turn, no duplicates, roster limits, clean finish', async () => {
  await no(pick('amy', { pid: 1, n: 0, team: 't1', counts: { t1_hr: 1 } }));
  await yes(startDraft());
  await no(pick('bob', { pid: 1, n: 0, team: 't2', counts: { t2_hr: 1 } }));
  await no(pick('bob', { pid: 1, n: 0, team: 't1', counts: { t1_hr: 1 } }));
  await no(pick('amy', { pid: 1, n: 0, team: 't1', counts: { t1_hr: 1, t2_hr: 1 } }));
  await no(pick('amy', { pid: 1, n: 0, team: 't1', counts: { t1_hr: 1 }, state: { order: ['t1'] } }));
  await no(pick('amy', { pid: 1, n: 0, team: 't1', counts: { t1_hr: 1 }, spot: { addedOn: '2020-01-01' } }));
  await no(pick('amy', { pid: 1, n: 0, team: 't1', counts: { t1_hr: 1 }, done: true }));
  await yes(pick('amy', { pid: 1, n: 0, team: 't1', counts: { t1_hr: 1 } }));
  await no(pick('bob', { pid: 1, n: 1, team: 't2', counts: { t1_hr: 1, t2_hr: 1 } }));
  await yes(pick('bob', { pid: 2, n: 1, team: 't2', counts: { t1_hr: 1, t2_hr: 1 } }));
  await no(pick('bob', { pid: 3, n: 2, team: 't2', counts: { t1_hr: 1, t2_hr: 2 } }));
  await yes(pick('boss', { pid: 3, type: 'hbp', n: 2, team: 't2', counts: { t1_hr: 1, t2_hr: 1, t2_hbp: 1 } }));
  await no(pick('amy', { pid: 4, type: 'hbp', n: 3, team: 't1', counts: { t1_hr: 1, t2_hr: 1, t2_hbp: 1, t1_hbp: 1 } }));
  await yes(pick('amy', { pid: 4, type: 'hbp', n: 3, team: 't1', done: true, counts: { t1_hr: 1, t2_hr: 1, t2_hbp: 1, t1_hbp: 1 } }));
  await no(pick('amy', { pid: 5, n: 4, team: 't1', counts: {} }));
});

const T = Timestamp;
const auto = (uid, o) => pick(uid, { ...o, spot: { auto: true, by: uid }, state: { turnStartedAt: serverTimestamp() } });
const timed = (secsAgo, x = {}) => updateDoc(D(as('boss'), 'draft', 'state'), { status: 'active', order: ['t1', 't2', 't2', 't1'], pickSeconds: 30, autoPick: true, turnStartedAt: T.fromMillis(Date.now() - secsAgo * 1000), ...x });
const q = (uid, t, ...ids) => setDoc(D(as(uid), 'queues', t), { items: ids.map((id) => ({ id, name: 'X', type: 'hr' })) });
test('queues are private until the clock runs out', async () => {
  await yes(q('amy', 't1', 9)); await no(q('bob', 't1', 8)); await yes(getDoc(D(as('amy'), 'queues', 't1')));
  await no(getDoc(D(as('bob'), 'queues', 't1'))); await no(getDoc(D(as('boss'), 'queues', 't1'))); await no(getDoc(D(as('eve'), 'queues', 't1')));
  await yes(timed(5)); await no(getDoc(D(as('bob'), 'queues', 't1')));
  await yes(timed(60)); await yes(getDoc(D(as('bob'), 'queues', 't1'))); await no(getDoc(D(as('amy'), 'queues', 't2'))); await no(getDoc(D(as('eve'), 'queues', 't1')));
  await yes(timed(60, { autoPick: false })); await no(getDoc(D(as('bob'), 'queues', 't1')));
});
test('auto-pick: only after time, only when on, and it must follow the queue', async () => {
  const c = { t1_hr: 1 };
  await yes(q('amy', 't1', 9));
  await yes(timed(5)); await no(auto('bob', { pid: 9, n: 0, team: 't1', counts: c }));
  await yes(timed(60, { autoPick: false })); await no(auto('bob', { pid: 9, n: 0, team: 't1', counts: c }));
  await yes(timed(60)); await no(auto('bob', { pid: 5, n: 0, team: 't1', counts: c })); await no(auto('eve', { pid: 9, n: 0, team: 't1', counts: c }));
  await no(pick('bob', { pid: 9, n: 0, team: 't1', counts: c, state: { turnStartedAt: serverTimestamp() } }));
  await no(pick('bob', { pid: 9, n: 0, team: 't1', counts: c, spot: { auto: true, by: 'amy' }, state: { turnStartedAt: serverTimestamp() } }));
  await yes(auto('bob', { pid: 9, n: 0, team: 't1', counts: c }));
  // Bob's own turn: he can't stretch his clock, and he can pick normally.
  await no(pick('bob', { pid: 2, n: 1, team: 't2', counts: { ...c, t2_hr: 1 } }));
  await no(pick('bob', { pid: 2, n: 1, team: 't2', counts: { ...c, t2_hr: 1 }, state: { turnStartedAt: T.fromMillis(Date.now() + 9e6) } }));
  await yes(pick('bob', { pid: 2, n: 1, team: 't2', counts: { ...c, t2_hr: 1 }, state: { turnStartedAt: serverTimestamp() } }));
});
test('auto-pick moves on when the queued player is gone or there is no queue', async () => {
  await yes(q('amy', 't1', 9)); await yes(timed(60, { order: ['t2', 't1', 't1', 't2'] }));
  await yes(pick('bob', { pid: 9, n: 0, team: 't2', counts: { t2_hr: 1 }, state: { turnStartedAt: serverTimestamp() } }));
  await yes(updateDoc(D(as('boss'), 'draft', 'state'), { turnStartedAt: T.fromMillis(Date.now() - 60000) }));
  await yes(auto('boss', { pid: 5, n: 1, team: 't1', counts: { t2_hr: 1, t1_hr: 1 } }));
  await yes(updateDoc(D(as('boss'), 'draft', 'state'), { turnStartedAt: T.fromMillis(Date.now() - 60000) }));
  await yes(auto('bob', { pid: 6, type: 'hbp', n: 2, team: 't1', counts: { t2_hr: 1, t1_hr: 1, t1_hbp: 1 } }));
});
test('full lineup: picks name a real position, within its limit, and auto-pick only skips someone who cannot fit', async () => {
  const lineup = { C: 1, SS: 1, DH: 1 }, set = () => updateDoc(D(as('boss')), { settings: { hrSlots: 3, hbpSlots: 1, lineup } });
  const order = ['t1', 't1', 't1', 't1', 't2', 't2', 't2', 't2'], P = (x) => pick('amy', { team: 't1', ...x });
  await no(updateDoc(D(as('amy')), { 'settings.lineup': { C: 9 } }));
  await yes(startDraft()); await no(pick('amy', { pid: 1, n: 0, team: 't1', counts: { t1_hr: 1 }, spot: { slot: 'SS' } }));
  await yes(set()); await yes(updateDoc(D(as('boss'), 'draft', 'state'), { order }));
  await no(P({ pid: 1, n: 0, counts: { t1_hr: 1 } })); await no(P({ pid: 1, n: 0, counts: { t1_P: 1 }, spot: { slot: 'P' } }));
  await no(P({ pid: 1, n: 0, counts: { t1_C: 1 }, spot: { slot: 'SS' } }));
  await no(P({ pid: 1, type: 'hbp', n: 0, counts: { t1_SS: 1 }, spot: { slot: 'SS' } }));
  await yes(P({ pid: 1, n: 0, counts: { t1_SS: 1 }, spot: { slot: 'SS' } }));
  await no(P({ pid: 2, n: 1, counts: { t1_SS: 2 }, spot: { slot: 'SS' } }));
  const Q = (...items) => setDoc(D(as('amy'), 'queues', 't1'), { items }), it = { id: 7, name: 'X', type: 'hr', slot: 'SS' };
  await yes(Q(it)); await yes(timed(60, { order }));
  const A = (x) => pick('bob', { team: 't1', ...x, spot: { ...x.spot, auto: true, by: 'bob' }, state: { turnStartedAt: serverTimestamp() } });
  await no(A({ pid: 2, n: 1, counts: { t1_SS: 1, t1_C: 1 }, spot: { slot: 'C' } })); // 7 still fits at DH
  await yes(P({ pid: 2, n: 1, counts: { t1_SS: 1, t1_DH: 1 }, spot: { slot: 'DH' }, state: { turnStartedAt: serverTimestamp() } }));
  await yes(timed(60, { order }));
  await yes(A({ pid: 3, n: 2, counts: { t1_SS: 1, t1_DH: 1, t1_C: 1 }, spot: { slot: 'C' } })); // now 7 has nowhere to go
  await yes(P({ pid: 4, type: 'hbp', n: 3, counts: { t1_SS: 1, t1_DH: 1, t1_C: 1, t1_hbp: 1 }, state: { turnStartedAt: serverTimestamp() } }));
});
test('phone records are private and server secrets are unreachable', async () => {
  const x = as('amy'), P = (db) => doc(db, 'users', 'amy', 'push', 'd1'), ok = { endpoint: 'https://fcm.googleapis.com/x', p256dh: 'a', auth: 'b', mode: 'mine', at: 1 };
  await yes(setDoc(P(x), ok)); await yes(getDoc(P(x))); await no(getDoc(P(as('bob')))); await no(setDoc(P(as('bob')), ok));
  await no(setDoc(P(x), { ...ok, mode: 'all' })); await no(setDoc(P(x), { ...ok, endpoint: 'http://x' })); await no(setDoc(P(x), { ...ok, extra: 1 }));
  await yes(getDoc(doc(x, 'config', 'push'))); await no(setDoc(doc(x, 'config', 'push'), { publicKey: 'evil' }));
  await no(getDoc(doc(x, 'server', 'push'))); await no(setDoc(doc(x, 'server', 'push'), { a: 1 }));
});
