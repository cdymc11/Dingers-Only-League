import { initializeApp } from 'firebase/app';
import {
  getAuth, connectAuthEmulator, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, sendPasswordResetEmail, updateProfile, deleteUser, reauthenticateWithCredential, EmailAuthProvider,
  GoogleAuthProvider, signInWithPopup, reauthenticateWithPopup,
} from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  onSnapshot, query, where, getDocsFromServer, writeBatch, runTransaction, serverTimestamp, disableNetwork, enableNetwork,
} from 'firebase/firestore';
import { firebaseConfig } from './config.js';
import { LOGO_KEYS, freeLogo, logoColor } from './lib/logos.js';
import { DEFAULT_SETTINGS, DEFAULT_RULES, addDays, buildOrder, clash } from './lib/scoring.js';
import { FULL, SPOTS, lineupSize, placeName, placeOf, roomFor, typeOf } from './lib/lineup.js';

const EMU = !!import.meta.env.VITE_EMULATORS;
const app = initializeApp(EMU ? { ...firebaseConfig, projectId: 'demo-dingers' } : firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
if (EMU) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

// When a phone puts the app to sleep, the live connection can die without anyone noticing: the screen stops
// updating, but saving still works because that uses its own requests. Off and on again opens a fresh one, and
// every listener catches up. Unsent changes are kept.
let mending;
export const reconnect = () => (mending ||= disableNetwork(db).finally(() => enableNetwork(db)).finally(() => { mending = null; }));
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else if (hiddenAt && Date.now() - hiddenAt > 2000) reconnect().catch(() => {}); });
window.addEventListener('pageshow', (e) => { if (e.persisted) reconnect().catch(() => {}); });

const L = (id, ...rest) => doc(db, 'leagues', id, ...rest);
const Lc = (id, name) => collection(db, 'leagues', id, name);
const mine = (id) => doc(db, 'users', auth.currentUser.uid, 'leagues', id);
const uid = () => auth.currentUser.uid;
const myName = () => (auth.currentUser.displayName || 'Player').trim().slice(0, 30);
const rid = () => doc(collection(db, 'x')).id;

const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => ALPHA[n % ALPHA.length]).join('');
export const cleanCode = (s) => {
  const m = /join\/([a-z0-9]+)/i.exec(s);
  return (m ? m[1] : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
};

// ---- Accounts -------------------------------------------------------------
export const watchUser = (fn) => onAuthStateChanged(auth, fn);
export const signIn = (email, pw) => signInWithEmailAndPassword(auth, email.trim(), pw);
export async function signUp(name, email, pw) {
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), pw);
  await updateProfile(user, { displayName: name.trim() });
  return user;
}
export const signInGoogle = () => signInWithPopup(auth, new GoogleAuthProvider());
// Only offer Google once it's switched on in the Firebase console.
export async function googleReady() {
  if (EMU) return true;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${firebaseConfig.apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ providerId: 'google.com', continueUri: `https://${firebaseConfig.authDomain}/__/auth/handler` }),
  });
  return r.ok;
}
export const hasPassword = () => !!auth.currentUser?.providerData.some((p) => p.providerId === 'password');
export const resetPassword = (email) => sendPasswordResetEmail(auth, email.trim());
export async function logOut() {
  // Whoever uses this phone next shouldn't get your alerts.
  await import('./push.js').then((p) => p.turnOff()).catch(() => {});
  await signOut(auth);
}

// ---- Notifications (one record per phone, private to its owner) ----
const pushDoc = (id) => doc(db, 'users', auth.currentUser.uid, 'push', id);
export const getPushKey = async () => (await getDoc(doc(db, 'config', 'push'))).data()?.publicKey;
export const readPush = async (id) => (await getDoc(pushDoc(id))).data() || null;
export const savePush = (id, data) => setDoc(pushDoc(id), data, { merge: true });
export const dropPush = (id) => deleteDoc(pushDoc(id));

export async function renameMe(name, leagueIds) {
  await updateProfile(auth.currentUser, { displayName: name });
  for (const id of leagueIds) {
    const m = await getDoc(L(id, 'members', uid())).catch(() => null);
    if (!m?.exists()) continue;
    await updateDoc(m.ref, { name });
  }
}

export async function deleteAccount(password, leagueIds) {
  const user = auth.currentUser;
  if (hasPassword()) await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  else await reauthenticateWithPopup(user, new GoogleAuthProvider());
  const joined = [];
  for (const id of leagueIds) {
    const s = await getDoc(L(id)).catch(() => null);
    if (!s?.exists()) continue;
    if (s.data().ownerUid === user.uid) throw new Error(`You run "${s.data().name}". Hand it to someone else or delete it first.`);
    joined.push(id);
  }
  for (const id of joined) await leaveLeague(id);
  for (const id of leagueIds) await deleteDoc(mine(id));
  for (const d of (await getDocs(collection(db, 'users', user.uid, 'push'))).docs) await deleteDoc(d.ref);
  await deleteUser(user);
}

export function friendly(e) {
  const map = {
    'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
    'auth/invalid-credential': 'That email and password don’t match.',
    'auth/wrong-password': 'That password isn’t right.',
    'auth/user-not-found': 'No account uses that email.',
    'auth/invalid-email': 'That email address doesn’t look right.',
    'auth/weak-password': 'Use at least 6 characters for the password.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups, or use email instead.',
    'auth/popup-closed-by-user': 'The Google window closed before you finished. Try again.',
    'auth/cancelled-popup-request': 'The Google window closed before you finished. Try again.',
    'auth/user-mismatch': 'That’s a different Google account. Choose the one you signed in with.',
    'auth/network-request-failed': 'No connection. Check your signal and try again.',
    'permission-denied': 'That change wasn’t allowed. Someone may have changed it first, so check and try again.',
    unavailable: 'No connection. Check your signal and try again.',
  };
  return map[e?.code] || (e?.code ? `Something went wrong (${e.code}). Try again.` : e?.message) || 'Something went wrong. Try again.';
}

// ---- Leagues --------------------------------------------------------------
export const watchMyLeagues = (u, fn, bad) => onSnapshot(collection(db, 'users', u, 'leagues'),
  (s) => fn(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.joinedAt - a.joinedAt)), bad);

const freshTeam = (i, emblem = LOGO_KEYS[i % LOGO_KEYS.length]) => ({ name: `Team ${i + 1}`, ownerUid: null, ownerName: '', emblem, color: logoColor(emblem), adjustment: 0, adjustNote: '', sort: i });

export async function createLeague({ name, teamCount, season, style }) {
  const id = rid(), code = newCode(), now = Date.now();
  const b = writeBatch(db);
  b.set(L(id), { name, season, ownerUid: uid(), inviteCode: code, settings: style === 'full' ? { ...DEFAULT_SETTINGS, lineup: FULL, hrSlots: lineupSize(FULL) } : DEFAULT_SETTINGS, rulesText: DEFAULT_RULES, createdAt: now });
  b.set(doc(db, 'invites', code), { leagueId: id, name });
  b.set(L(id, 'members', uid()), { name: myName(), teamId: null, code, joinedAt: now });
  b.set(L(id, 'draft', 'state'), { status: 'setup', format: 'snake', order: [], current: 0, counts: {}, lastPick: null });
  for (let i = 0; i < teamCount; i++) b.set(L(id, 'teams', rid()), freshTeam(i));
  b.set(mine(id), { name, joinedAt: now });
  await b.commit();
  return id;
}

export async function lookUpInvite(code) {
  const s = await getDoc(doc(db, 'invites', code || '-'));
  return s.exists() ? s.data() : null;
}

export async function joinLeague(code) {
  const inv = await lookUpInvite(code);
  if (!inv) throw new Error('That invite code isn’t active. Ask your commissioner for a new link.');
  const id = inv.leagueId, now = Date.now();
  // Already in? (The league is only readable by members.)
  const already = await getDoc(L(id)).then((s) => s.exists(), () => false);
  const b = writeBatch(db);
  if (!already) b.set(L(id, 'members', uid()), { name: myName(), teamId: null, code, joinedAt: now });
  b.set(mine(id), { name: inv.name, joinedAt: now }, { merge: true });
  await b.commit();
  return id;
}

export const syncName = (id, name) => updateDoc(mine(id), { name });
export const forgetLeague = (id) => deleteDoc(mine(id));

export function watchLeague(id, on, bad) {
  const list = (key) => onSnapshot(Lc(id, key), (s) => on(key, s.docs.map((d) => ({ id: d.id, ...d.data() }))), bad);
  const stops = [
    onSnapshot(L(id), (s) => (s.exists() ? on('league', { id, ...s.data() }) : bad({ code: 'gone' })), bad),
    onSnapshot(L(id, 'draft', 'state'), (s) => on('draft', s.data({ serverTimestamps: 'estimate' }) || null), bad),
    ...['members', 'teams', 'players', 'moves'].map(list),
  ];
  return () => stops.forEach((f) => f());
}

export async function claimTeam(id, teamId) {
  const b = writeBatch(db);
  b.update(L(id, 'teams', teamId), { ownerUid: uid(), ownerName: myName() });
  b.update(L(id, 'members', uid()), { teamId });
  await b.commit();
}

export async function leaveLeague(id, who = uid()) {
  const m = await getDoc(L(id, 'members', who));
  const b = writeBatch(db);
  if (m.data()?.teamId) b.update(L(id, 'teams', m.data().teamId), { ownerUid: null, ownerName: '' });
  b.delete(m.ref);
  if (who === uid()) b.delete(mine(id));
  await b.commit();
}

export const saveTeam = (id, teamId, patch) => updateDoc(L(id, 'teams', teamId), patch);

// ---- Commissioner ---------------------------------------------------------
export async function saveLeague(league, patch) {
  const b = writeBatch(db);
  b.update(L(league.id), patch);
  if (patch.name) b.set(doc(db, 'invites', league.inviteCode), { leagueId: league.id, name: patch.name });
  await b.commit();
}
export async function resetInvite(league) {
  const code = newCode(), b = writeBatch(db);
  b.update(L(league.id), { inviteCode: code });
  b.set(doc(db, 'invites', code), { leagueId: league.id, name: league.name });
  b.delete(doc(db, 'invites', league.inviteCode));
  await b.commit();
}
export async function assignTeam(id, teams, team, member) {
  const b = writeBatch(db);
  if (team.ownerUid) b.update(L(id, 'members', team.ownerUid), { teamId: null });
  if (member) {
    const had = teams.find((t) => t.ownerUid === member.id);
    if (had) b.update(L(id, 'teams', had.id), { ownerUid: null, ownerName: '' });
    b.update(L(id, 'members', member.id), { teamId: team.id });
  }
  b.update(L(id, 'teams', team.id), { ownerUid: member?.id || null, ownerName: member?.name || '' });
  await b.commit();
}
export const addTeam = (id, teams) => setDoc(L(id, 'teams', rid()), { ...freshTeam(teams.length, freeLogo(teams)), sort: Math.max(-1, ...teams.map((t) => t.sort || 0)) + 1 });
export async function removeTeam(id, team, players, moves) {
  const b = writeBatch(db);
  players.filter((p) => p.teamId === team.id).forEach((p) => b.delete(L(id, 'players', p.id)));
  moves.filter((m) => m.teamId === team.id).forEach((m) => b.delete(L(id, 'moves', m.id)));
  if (team.ownerUid) b.update(L(id, 'members', team.ownerUid), { teamId: null });
  b.delete(L(id, 'queues', team.id));
  b.delete(L(id, 'teams', team.id));
  await b.commit();
}
export async function deleteLeague(league) {
  const refs = [];
  for (const c of ['players', 'moves', 'draft', 'teams', 'members']) (await getDocs(Lc(league.id, c))).forEach((d) => { refs.push(d.ref); if (c === 'teams') refs.push(L(league.id, 'queues', d.id)); });
  const me = L(league.id, 'members', uid()).path;
  const rest = refs.filter((r) => r.path !== me);
  while (rest.length) { const b = writeBatch(db); rest.splice(0, 200).forEach((r) => b.delete(r)); await b.commit(); }
  const b = writeBatch(db);
  b.delete(doc(db, 'invites', league.inviteCode));
  b.delete(L(league.id, 'members', uid()));
  b.delete(L(league.id));
  b.delete(mine(league.id));
  await b.commit();
}

// `type` is what scores. `slot` is only there in a full lineup league: the position this player fills.
const spotDoc = (player, teamId, place, x = {}) => ({ playerId: player.id, name: player.name, teamId, type: typeOf(place), ...(SPOTS.includes(place) ? { slot: place } : {}), pickNo: null, addedOn: null, droppedOn: null, ...x });

async function mustBeFree(tx, id, player, ignore) {
  const s = await tx.get(L(id, 'players', 'p' + player.id));
  if (s.exists() && s.id !== ignore) throw new Error(`${player.name} is already on a team.`);
}
// No homer may count for two teams. Asks the server for the player's other stints, so an old page can't slip one through.
// `then` turns the clashing stint into what to do about it.
const day = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
async function mustNotOverlap(id, player, from, then, ignore) {
  const all = (await getDocsFromServer(query(Lc(id, 'players'), where('playerId', '==', player.id)))).docs;
  const s = clash(all.filter((x) => x.id !== ignore).map((x) => x.data()), player.id, from);
  if (!s) return;
  if (!s.droppedOn) throw new Error(`${player.name} is already on a team.`);
  const team = (await getDoc(L(id, 'teams', s.teamId))).data()?.name || 'another team';
  throw new Error(`${player.name} was on ${team} through ${day(addDays(s.droppedOn, -1))}. ${then(day(s.droppedOn))}`);
}
export async function rosterAdd(id, player, teamId, place) {
  await mustNotOverlap(id, player, null, (d) => `Use Make moves instead, starting ${d} or later.`);
  return runTransaction(db, async (tx) => {
    await mustBeFree(tx, id, player);
    tx.set(L(id, 'players', 'p' + player.id), spotDoc(player, teamId, place, { at: Date.now() }));
  });
}
export const rosterRemove = (id, spotId) => deleteDoc(L(id, 'players', spotId));

export async function makeMove(id, { team, out, player, date }) {
  if (out.addedOn && date < out.addedOn) throw new Error(`${out.name} joined ${team.name} on ${day(out.addedOn)}. Pick that day or later.`);
  await mustNotOverlap(id, player, date, (d) => `Pick ${d} or later.`);
  return runTransaction(db, async (tx) => {
    await mustBeFree(tx, id, player);
    const m = rid();
    const old = await tx.get(L(id, 'players', out.id));
    if (!old.exists()) throw new Error(`${out.name} is no longer on this team.`);
    tx.delete(old.ref);
    tx.set(L(id, 'players', `x${out.playerId}_${m}`), { ...old.data(), droppedOn: date });
    tx.set(L(id, 'players', 'p' + player.id), spotDoc(player, team.id, placeOf(out), { addedOn: date }));
    tx.set(L(id, 'moves', m), { teamId: team.id, date, type: out.type, ...(out.slot ? { slot: out.slot } : {}), out: { id: out.playerId, name: out.name }, in: { id: player.id, name: player.name }, createdAt: Date.now() });
  });
}
export async function undoMove(id, m) {
  const old = `x${m.out.id}_${m.id}`, was = await getDoc(L(id, 'players', old));
  if (was.exists()) await mustNotOverlap(id, m.out, was.data().addedOn, (d) => `Undoing this would count those days twice. Make a new move instead, starting ${d} or later.`, old);
  return runTransaction(db, async (tx) => {
    const added = await tx.get(L(id, 'players', 'p' + m.in.id));
    const gone = await tx.get(L(id, 'players', `x${m.out.id}_${m.id}`));
    await mustBeFree(tx, id, m.out);
    if (!gone.exists() || !added.exists() || added.data().teamId !== m.teamId || added.data().addedOn !== m.date) throw new Error('This team has moved again since. Undo the newer move first.');
    tx.delete(added.ref); tx.delete(gone.ref);
    tx.set(L(id, 'players', 'p' + m.out.id), { ...gone.data(), droppedOn: null });
    tx.delete(L(id, 'moves', m.id));
  });
}

// ---- Draft ----------------------------------------------------------------
const draftRef = (id) => L(id, 'draft', 'state');
// Says nothing until the server has answered. On a bad connection Firestore first reports "no such
// queue", and believing that would let the next tap overwrite a real one.
// Right after someone takes a team, the page knows before the server does and gets refused, which
// ends the listener for good. So start it again until it works.
export function watchQueue(id, teamId, fn) {
  let stop, timer, wait = 500;
  const start = () => {
    stop = onSnapshot(L(id, 'queues', teamId), { includeMetadataChanges: true },
      (s) => { wait = 500; if (s.exists() || !s.metadata.fromCache) fn(s.data()?.items || []); },
      (e) => { console.warn('Queue will retry:', e.code); timer = setTimeout(start, wait); wait = Math.min(wait * 2, 15000); });
  };
  start();
  return () => { clearTimeout(timer); stop(); };
}
// Read inside a transaction on purpose. A plain read rides on the page's long-open connection,
// and the rules then judge "is time up?" by when that connection started.
export const getQueue = (id, teamId) => runTransaction(db, async (tx) => (await tx.get(L(id, 'queues', teamId))).data()?.items || []);
export const saveQueue = (id, teamId, items) => setDoc(L(id, 'queues', teamId), { items: items.slice(0, 60).map(({ id, name, type, slot }) => ({ id, name, type, ...(slot ? { slot } : {}) })) });

// While drafting, compare the screen with the server and reconnect if it has fallen behind. One mismatch can just be
// an update on its way, so look twice. The read is a transaction because those don't use the live connection.
const DRAFT_KEYS = ['status', 'current', 'lastPick', 'pickSeconds', 'autoPick'];
export function keepDraftLive(id, onScreen, every) {
  let timer, dead = false, behind = 0, turn = 0;
  const later = (ms) => { clearTimeout(timer); if (!dead) timer = setTimeout(look, ms); };
  const look = async () => {
    const mine = ++turn; let next = every;
    if (!document.hidden) {
      try {
        const real = await Promise.race([runTransaction(db, async (tx) => (await tx.get(draftRef(id))).data()), new Promise((_, no) => { setTimeout(no, 8000, new Error('slow')); })]);
        const seen = onScreen();
        if (dead || mine !== turn) return;
        if (DRAFT_KEYS.every((k) => (real?.[k] ?? null) === (seen?.[k] ?? null))) behind = 0;
        else if (++behind < 2) next = 1000;
        else { behind = 0; next = 3000; await reconnect(); }
      } catch { /* no signal: try again next time */ }
    }
    if (mine === turn) later(next);
  };
  later(every);
  return { soon: () => { turn++; later(700); }, stop: () => { dead = true; clearTimeout(timer); } };
}

// Phone clocks can be off, so the countdown follows the server's.
let skew = 0;
export const serverNow = () => Date.now() + skew;
export async function syncClock() {
  const t = Date.now(), r = await fetch('/', { method: 'HEAD', cache: 'no-store' }), at = Date.parse(r.headers.get('date'));
  if (at) skew = at + 500 - (t + Date.now()) / 2;
}

export const startDraft = (league, teamIds, format, clock) => updateDoc(draftRef(league.id), {
  status: 'active', format, ...clock, turnStartedAt: serverTimestamp(), current: 0, counts: {}, lastPick: null,
  order: buildOrder(teamIds, Number(league.settings.hrSlots) + Number(league.settings.hbpSlots), format),
});
// Anything the commissioner changes mid-draft gives the team on the clock a fresh turn.
export const setDraft = (id, patch) => updateDoc(draftRef(id), { ...patch, turnStartedAt: serverTimestamp() });

export const makePick = (league, player, place, expected, auto = false) => runTransaction(db, async (tx) => {
  const d = (await tx.get(draftRef(league.id))).data();
  if (d.status !== 'active') throw new Error('The draft isn’t running right now.');
  if (d.current !== expected) throw new Error('That pick was just made. Check who’s up now.');
  await mustBeFree(tx, league.id, player);
  const teamId = d.order[d.current], key = `${teamId}_${place}`, n = (d.counts[key] || 0) + 1;
  if (n > roomFor(league.settings, place)) throw new Error(`That team’s ${placeName(place)} spots are full.`);
  const pid = 'p' + player.id;
  tx.set(L(league.id, 'players', pid), spotDoc(player, teamId, place, { pickNo: d.current, ...(auto ? { auto: true, by: uid() } : {}) }));
  tx.update(draftRef(league.id), { turnStartedAt: serverTimestamp(), current: d.current + 1, lastPick: pid, counts: { ...d.counts, [key]: n }, status: d.current + 1 === d.order.length ? 'done' : 'active' });
});

export const undoPick = (id, players) => runTransaction(db, async (tx) => {
  const d = (await tx.get(draftRef(id))).data();
  const last = players.find((p) => p.pickNo === d.current - 1);
  if (!last) throw new Error('There’s no pick to undo.');
  const key = `${last.teamId}_${placeOf(last)}`;
  tx.delete(L(id, 'players', last.id));
  tx.update(draftRef(id), { turnStartedAt: serverTimestamp(), current: d.current - 1, status: 'active', counts: { ...d.counts, [key]: d.counts[key] - 1 }, lastPick: players.find((p) => p.pickNo === d.current - 2)?.id || null });
});

export async function resetDraft(id, players, moves) {
  const refs = [...players.map((p) => L(id, 'players', p.id)), ...moves.map((m) => L(id, 'moves', m.id))];
  while (refs.length) { const b = writeBatch(db); refs.splice(0, 200).forEach((r) => b.delete(r)); await b.commit(); }
  await updateDoc(draftRef(id), { status: 'setup', order: [], current: 0, counts: {}, lastPick: null });
}
