// Runs the real sender against a local database, with a fake game day and a fake phone network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { run } from '../notifier/run.mjs';
import { realPush } from '../notifier/alerts.mjs';
const { initializeApp } = await import(createRequire(new URL('../notifier/run.mjs', import.meta.url)).resolve('firebase-admin/app'));
const { getFirestore } = await import(createRequire(new URL('../notifier/run.mjs', import.meta.url)).resolve('firebase-admin/firestore'));
const db = getFirestore(initializeApp({ projectId: 'demo-dingers' }));
const day = '2027-05-02';

// The rules tests share this database, so start clean. The emulator host is only set locally.
test.before(async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'only run against the emulator');
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-dingers/databases/(default)/documents`, { method: 'DELETE' });
});

test('the right people hear about the right players, once', async () => {
  const W = (p, d) => db.doc(p).set(d);
  const phone = (uid, id, x = {}) => W(`users/${uid}/push/${id}`, { endpoint: `https://fcm.googleapis.com/${id}`, p256dh: 'k', auth: 'a', mode: 'mine', at: 1, ...x });
  await W('leagues/L', { name: 'Test League', season: 2027, settings: { startDate: null } });
  await W('leagues/OLD', { name: 'Practice', season: 2026, settings: {} });
  for (const u of ['amy', 'bob']) { await W(`leagues/L/members/${u}`, { name: u }); await W(`leagues/L/teams/t-${u}`, { name: `${u} FC`, ownerUid: u }); }
  for (const u of ['amy', 'bob', 'eve']) { await W(`users/${u}/leagues/L`, { name: 'x' }); await W(`users/${u}/leagues/OLD`, { name: 'x' }); }
  await W('leagues/OLD/members/amy', { name: 'amy' }); await W('leagues/OLD/teams/t', { name: 'old', ownerUid: 'amy' }); await W('leagues/OLD/players/p1', { playerId: 1, name: 'Ace', teamId: 't', type: 'hr' });
  const spot = (id, team, type, x = {}) => W(`leagues/L/players/p${id}${x.droppedOn ? 'x' : ''}`, { playerId: id, name: `Player ${id}`, teamId: team, type, addedOn: null, droppedOn: null, ...x });
  await spot(1, 't-amy', 'hr'); await spot(2, 't-bob', 'hbp'); await spot(3, 't-amy', 'hr', { droppedOn: '2027-04-20' }); await spot(4, 't-amy', 'hr', { addedOn: '2027-05-09' });
  await phone('amy', 'amy1', { welcome: true }); await phone('bob', 'bob1', { mode: 'league' }); await phone('eve', 'eve1', { mode: 'league' }); await phone('amy', 'dead'); await phone('bob', 'evil', { endpoint: 'https://example.com/x' });

  let log = [];
  const send = async (s, body) => { const id = s.endpoint.split('/').pop(); if (id === 'dead') throw Object.assign(new Error(), { statusCode: 410 }); log.push([id, JSON.parse(body).title]); };
  const go = async (hits) => { log = []; return run(db, { send, today: day, getDay: async () => ({ games: [{ id: 77, hits }] }) }); };

  let r = await go([]);
  assert.deepEqual(log, [['amy1', '⚾ Notifications are working']]); assert.equal(r.devices, 4);
  r = await go([[1, 1, 1], [2, 1, 0], [3, 1, 0], [4, 1, 0], [99, 2, 0]]);
  assert.deepEqual(log.sort(), [['amy1', '💣 Player 1 went deep'], ['bob1', '💣 Player 1 went deep']]); assert.equal(r.removed, 1);
  await go([[1, 1, 1], [2, 1, 0]]); assert.deepEqual(log, [], 'no repeats');
  await go([[1, 3, 1], [2, 1, 1]]);
  assert.deepEqual(log.sort(), [['amy1', '💣 Player 1 hit 2 homers'], ['bob1', '💣 Player 1 hit 2 homers'], ['bob1', '🤕 Player 2 got plunked']]);
  const keys = (await db.doc('server/push').get()).data();
  assert.equal((await db.doc('config/push').get()).data().publicKey, keys.publicKey); assert.ok(keys.privateKey);
});
test('only real push services', () => {
  assert.ok(realPush('https://web.push.apple.com/abc')); assert.ok(realPush('https://updates.push.services.mozilla.com/x'));
  assert.ok(!realPush('https://evilfcm.googleapis.com.example.com/')); assert.ok(!realPush('https://xfcm.googleapis.com/')); assert.ok(!realPush('nope'));
});
test('builds a real encrypted message for Apple', async () => {
  const webpush = await import(createRequire(new URL('../notifier/run.mjs', import.meta.url)).resolve('web-push'));
  const { createECDH, randomBytes } = await import('node:crypto');
  const e = createECDH('prime256v1'); e.generateKeys();
  const k = webpush.generateVAPIDKeys();
  const d = webpush.generateRequestDetails({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: e.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } }, '{"title":"x"}', { TTL: 3600, urgency: 'high', vapidDetails: { subject: 'https://dingers-only-league.web.app', publicKey: k.publicKey, privateKey: k.privateKey } });
  assert.ok(d.body.length > 50); assert.match(d.headers.Authorization, /^vapid t=/); assert.equal(d.headers['Content-Encoding'], 'aes128gcm');
});
