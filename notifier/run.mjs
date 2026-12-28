// Runs on a schedule (.github/workflows/notify.yml). The logs are public, so never print names, ids or addresses.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import * as webpush from 'web-push';
import { baseballToday, fetchDay } from '../src/lib/mlb.js';
import { fresh, messagesFor, realPush } from './alerts.mjs';

export async function run(db, { send, today = baseballToday(), getDay = fetchDay, keysFor = () => webpush.generateVAPIDKeys() }) {
  // First run makes the signing keys. The private one stays where no app can read it.
  const keyRef = db.doc('server/push');
  let keys = (await keyRef.get()).data();
  if (!keys) {
    keys = keysFor();
    await keyRef.set(keys);
  }
  const pub = db.doc('config/push');
  if ((await pub.get()).data()?.publicKey !== keys.publicKey) await pub.set({ publicKey: keys.publicKey });

  const people = (await db.collectionGroup('push').get()).docs
    .map((d) => ({ ref: d.ref, uid: d.ref.parent.parent.id, ...d.data() })).filter((p) => realPush(p.endpoint));
  const result = { devices: people.length, events: 0, sent: 0, failed: 0, removed: 0 };
  const push = async (p, msg) => {
    try { await send({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify(msg), keys); result.sent++; }
    catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) { await p.ref.delete(); result.removed++; } else result.failed++;
    }
  };

  for (const p of people.filter((x) => x.welcome)) {
    await p.ref.update({ welcome: FieldValue.delete() });
    await push(p, { title: '⚾ Notifications are working', body: 'We’ll let you know when your players score.', url: '/', tag: 'welcome' });
  }

  const { games } = await getDay(today);
  const sentRef = db.doc('server/sent'), was = (await sentRef.get()).data();
  const { events, counts } = fresh(games, was?.day === today ? was.counts : {});
  result.events = events.length;
  if (!events.length) return result;
  // Save first: if something breaks midway, a missed alert beats a repeated one.
  await sentRef.set({ day: today, counts });
  if (!people.length) return result;

  const leagueIds = new Set();
  for (const uid of new Set(people.map((p) => p.uid))) (await db.collection(`users/${uid}/leagues`).get()).forEach((d) => leagueIds.add(d.id));
  const ids = [...new Set(events.map((e) => e.playerId))], leagues = [];
  for (const id of leagueIds) {
    const ref = db.doc(`leagues/${id}`), league = (await ref.get()).data();
    if (!league || league.season !== Number(today.slice(0, 4))) continue;
    const spots = [];
    for (let i = 0; i < ids.length; i += 30) (await ref.collection('players').where('playerId', 'in', ids.slice(i, i + 30)).get()).forEach((d) => spots.push(d.data()));
    if (!spots.length) continue;
    const teams = {};
    for (const t of new Set(spots.map((s) => s.teamId))) teams[t] = (await ref.collection('teams').doc(t).get()).data();
    const members = new Set((await ref.collection('members').get()).docs.map((d) => d.id));
    leagues.push({ id, name: league.name, settings: league.settings, spots, teams, members });
  }
  for (const p of people) for (const m of messagesFor(p, leagues, events, today)) await push(p, m);
  return result;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (!process.env.SERVICE_ACCOUNT) { console.log('No service account secret, nothing to do.'); process.exit(0); }
  const db = getFirestore(initializeApp({ credential: cert(JSON.parse(process.env.SERVICE_ACCOUNT)) }));
  const send = (sub, body, k) => webpush.sendNotification(sub, body, { TTL: 3600, urgency: 'high', timeout: 10000, vapidDetails: { subject: 'https://dingers-only-league.web.app', publicKey: k.publicKey, privateKey: k.privateKey } });
  try { console.log(await run(db, { send })); }
  catch (e) {
    if (e.code !== 7) { console.error('Failed:', e.code || e.name); process.exit(1); }
    console.log('::error::This service account can’t use Firestore yet. Give it the "Cloud Datastore User" role in Google Cloud IAM.');
    process.exit(1);
  }
}
