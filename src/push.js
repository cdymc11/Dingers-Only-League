import { getPushKey, savePush, readPush, dropPush } from './db.js';

const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const current = async () => (able ? (await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()) || null : null);
const docId = async (endpoint) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');

// 'install' | 'unsupported' | 'blocked' | 'off' | { mode }
export async function pushState() {
  if (ios && !installed) return 'install';
  if (!able) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const sub = await current();
  const saved = sub && Notification.permission === 'granted' ? await readPush(await docId(sub.endpoint)) : null;
  return saved ? { mode: saved.mode } : 'off';
}

export async function turnOn(mode) {
  // Ask first: phones only allow the question straight after a tap.
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Your phone said no to notifications. You can allow them in its settings.');
  const key = await getPushKey();
  if (!key) throw new Error('Notifications aren’t ready yet. Try again later.');
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const old = await reg.pushManager.getSubscription();
  if (old) await old.unsubscribe();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = sub.toJSON();
  await savePush(await docId(endpoint), { endpoint, p256dh: keys.p256dh, auth: keys.auth, mode, welcome: true, at: Date.now() });
}

export async function setMode(mode) { const sub = await current(); await savePush(await docId(sub.endpoint), { mode }); }

export async function turnOff() {
  const sub = await current();
  if (!sub) return;
  await dropPush(await docId(sub.endpoint));
  await sub.unsubscribe();
}
