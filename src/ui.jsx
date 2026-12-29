import { Ballpark } from './ballpark.jsx';
import { useEffect, useRef, useState } from 'preact/hooks';
import { friendly } from './db.js';
import { LOGOS, logoOf } from './lib/logos.js';
import { homeSpot, placeName } from './lib/lineup.js';

let pushToast = () => {};
export const toast = (text, bad) => pushToast({ text, bad, at: Date.now() });
export function Toasts() {
  const [t, set] = useState(null);
  const ref = useRef();
  pushToast = set;
  // A popover sits above open sheets, so errors are never hidden behind one.
  useEffect(() => { const el = ref.current; if (!el.showPopover) return; if (el.matches(':popover-open')) el.hidePopover(); if (t) el.showPopover(); }, [t]);
  useEffect(() => { if (!t) return; const x = setTimeout(() => set(null), t.bad ? 6000 : 2800); return () => clearTimeout(x); }, [t]);
  return <div ref={ref} popover="manual" class="toast-wrap" role="status" aria-live="polite">{t && <div class={'toast' + (t.bad ? ' bad' : '')}>{t.text}</div>}</div>;
}

// Run something that saves: shows progress, reports errors, blocks double taps.
export function useSave() {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = async (fn, done) => {
    if (lock.current) return false;
    lock.current = true; setBusy(true);
    try { await fn(); if (done) toast(done); return true; }
    catch (e) { console.error(e); toast(friendly(e), true); return false; }
    finally { lock.current = false; setBusy(false); }
  };
  return [busy, run];
}

export const Btn = ({ kind = '', busy, children, ...p }) => <button type="button" class={'btn ' + kind} disabled={busy || p.disabled} {...p}>{children}</button>;

export const Field = ({ label, hint, children }) => <label class="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;

export function Seg({ value, onChange, options, label, under, disabled }) {
  return <div class={under ? 'subtabs' : 'seg'} role="group" aria-label={label}>{options.map(([v, t]) =>
    <button type="button" disabled={disabled} key={v} aria-pressed={v === value} onClick={() => onChange(v)}><span>{t}</span></button>)}</div>;
}

// A backwards K, the scorekeeper's mark for a batter who struck out without swinging, drawn like the signs fans hang up.
// It only ever means something bad: time ran out on a pick, or a losing place. Words nearby always say which.
export const Kay = ({ big }) => <span class={'kay' + (big ? ' big' : '')} aria-hidden="true"><b>K</b></span>;

// `sign` is a small card in the middle of the screen with no header of its own.
export function Sheet({ title, sub, art, sign, onClose, children }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current; d.showModal();
    document.body.classList.add('locked');
    return () => { document.body.classList.remove('locked'); d.close(); };
  }, []);
  return <dialog ref={ref} class={sign ? 'sheet sign' : 'sheet'} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}>
    <div class="sheet-in">{!sign && <header><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{art}<button type="button" class="x" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>}{children}</div>
  </dialog>;
}

export function Confirm({ title, text, action, danger, onYes, onClose }) {
  const [busy, run] = useSave();
  return <Sheet title={title} onClose={onClose}><p>{text}</p>
    <div class="row-btns"><Btn onClick={onClose}>Cancel</Btn><Btn kind={danger ? 'danger' : 'primary'} busy={busy} onClick={async () => (await run(onYes)) && onClose()}>{action}</Btn></div></Sheet>;
}

// `k` pins a backwards K to the corner of the logo.
export const Badge = ({ team, size = '', k }) => { const [, bg, art] = LOGOS[logoOf(team?.emblem)]; if (k) return <span class="with-k"><Badge team={team} size={size} /><Kay /></span>; return <span class={'emblem ' + size} style={{ background: bg }} aria-hidden="true"><svg viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: art }} /></span>; };

// Big condensed score.
export const Tiles = ({ n, small }) => <b class={'tiles' + (small ? ' small' : '')}>{n}</b>;

// A drawn player in his team's cap color. No photos or MLB logos.
const CAPS = { ARI: '#a71930', AZ: '#a71930', ATL: '#13274f', BAL: '#df4601', BOS: '#bd3039', CHC: '#0e3386', CWS: '#27251f', CHW: '#27251f', CIN: '#c6011f', CLE: '#0c2340', COL: '#33006f', DET: '#0c2c56', HOU: '#eb6e1f', KC: '#004687', LAA: '#ba0021', LAD: '#1a5fb4', MIA: '#00a3e0', MIL: '#12284b', MIN: '#002b5c', NYM: '#ff5910', NYY: '#1a2b4c', ATH: '#1f5a3c', OAK: '#1f5a3c', PHI: '#c22032', PIT: '#e0a912', SD: '#4a3227', SF: '#ee6a24', SEA: '#0c5c5c', STL: '#c41e3a', TB: '#0c2c56', TEX: '#003278', TOR: '#134a8e', WSH: '#ab0003' };
export const Face = ({ mlb, size = '' }) => { const c = CAPS[mlb] || '#7a7568'; return <span class={'face ' + size} aria-hidden="true"><svg viewBox="0 0 40 40">
  <path d="M5 40Q6 29 16 28H24Q34 29 35 40Z" fill={c} /><rect x="16" y="22" width="8" height="8" fill="#a8a296" /><ellipse cx="20" cy="18" rx="7.2" ry="8.6" fill="#bdb7aa" /><path d="M12.4 15Q12.6 6.8 20 6.8Q27.4 6.8 27.6 15ZM12 14.6H28Q31 14.8 30 17Q22 15.4 12 16.4Z" fill={c} /></svg></span>; };

// The cream band across the top of every screen.
// Your own things sit top right on every main page, apart from the league's. `mine` turns them on.
const Mine = () => <span class="mine-links"><a class="icon" href="#/alerts" aria-label="Notifications"><Icon name="bell" /></a><a class="icon" href="#/account" aria-label="Account"><Icon name="me" /></a></span>;
// Titles are in jersey script. Capitals in a row can't be read in script, and it only has Latin letters, so those names stay plain.
// Long names drop a size. `name` is the words when the title is more than words.
export const lettering = (name) => /\p{Lu}{3}|[^\p{Script=Latin}\p{N}\p{P}\p{S}\p{Z}\p{M}\u200d]/u.test(name) ? 'plain' : name.length > 16 ? 'long' : '';
export const Top = ({ title, name = title, sub, back, left, right, mine, children }) => <header class="top"><div class="top-row">
  {back && <button type="button" class="icon back" aria-label="Back" onClick={typeof back === 'function' ? back : goBack}><Icon name="back" /></button>}{left}
  <div class="top-title"><h1 class={lettering(name)}>{title}</h1>{sub && <p>{sub}</p>}</div>{right}{mine && <Mine />}</div>{children}</header>;
// One league screen: header, tabs, then the page. `notice` is whatever the league needs to say first.
// `plain` leaves out the ballpark, for the draft room and commissioner pages where people are busy.
export const Shell = ({ ctx, top, tabs, plain, children }) => <>{top}{tabs}<main class="page league">{ctx.notice}{!ctx.blocked && children}</main>{!plain && <Ballpark />}</>;
// Every icon in the app: 24 by 24, drawn with one line weight. Never type a symbol such as an arrow or a star,
// because phones draw those differently.
const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', recent: 'M3 6h18v12H3zM12 6v12M7.5 9.5v5M15 9.5h3v5h-3z', league: 'M6 3v18M6 4l14 5-14 5', // scoreboard, pennant
  team: 'M8 4L3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-1 2-7 2-8 0z', // jersey
  players: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5L21 21',
  draft: 'M4 6h16M4 12h9M4 18h9M18 11v8M14 15h8', me: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4.5 20c.5-4 3.5-5.5 7.5-5.5s7 1.5 7.5 5.5',
  open: 'M6 9l6 6 6-6', check: 'M5 12.5l4.5 4.5L19 7.5',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4', star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.05 5.9L12 16.9 6.75 19.7 7.8 13.8 3.5 9.7l5.9-.8z',
  back: 'M15 5l-7 7 7 7', go: 'M9 6l6 6-6 6', out: 'M8 16L17 7M9 7h8v8', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
};
export const Icon = ({ name }) => <svg class={name === 'go' || name === 'out' ? 'ic go' : 'ic'} viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;
export const Tabs = ({ items, on, label = 'Section' }) => <nav class="subtabs" aria-label={label}>{items.map(([k, t, href]) => <a key={k} href={href} aria-current={k === on ? 'page' : undefined}><span>{t}</span></a>)}</nav>;
export const Card = ({ title, more, href, children }) => <section class="card flush"><div class="card-head"><h2>{title}</h2>{more && <a class="link" href={href}>{more}</a>}</div>{children}</section>;

// Every kind of spot on a team and how many are open. 'all' means wherever there's room.
export const SpotPicker = ({ list, left, value, onChange }) => <div class="spots" role="group" aria-label="Position">{['all', ...list].map((p) => { const n = left(p);
  return <button type="button" key={p} aria-pressed={value === p} disabled={n <= 0} onClick={() => onChange(p)}><b>{p === 'all' ? 'All' : placeName(p)}</b><small>{n <= 0 ? 'Filled' : n === 1 ? 'Open' : `${n} left`}</small></button>; })}</div>;

export function Bars({ rows, label }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return <div class="bars" role="img" aria-label={`${label}: ${rows.map((r) => `${r.label} ${r.n}`).join(', ')}`}>{rows.map((r) => <div key={r.label}><b>{r.n}</b><i class={r.n === max ? 'hi' : ''} style={{ height: `${Math.round((r.n / max) * 66) + 2}px` }} /><span>{r.label}</span></div>)}</div>;
}

export const Empty = ({ title, children }) => <div class="empty"><h3>{title}</h3><p>{children}</p></div>;
export const Loading = ({ text = 'Loading' }) => <div class="loading" role="status"><span class="ball" />{text}</div>;

export const shortDate = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export async function share(title, url) {
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast('Couldn’t copy. Press and hold the link instead.', true); }
}

const flat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Player finder used by the draft, moves and roster edits.
// In the draft it shows last season; elsewhere, once games begin, this season.
// `fits` says whether someone with this MLB position can go where we're picking. `override` lets a commissioner see everyone anyway.
export function PlayerPicker({ stats, taken, type, fits, override, onPick, action = 'Add', drafting, queue, onQueue }) {
  const [q, setQ] = useState('');
  const [rookies, setRookies] = useState(false);
  const [everyone, setEveryone] = useState(false);
  const i = type === 'hr' ? 0 : 1, words = flat(q).split(/\s+/).filter(Boolean);
  if (!stats) return <Loading text="Loading players" />;
  const current = !drafting && !!stats.lastDay;
  const count = (id) => (current ? (stats.events[id] || []).reduce((s, e) => s + e[i + 1], 0) : stats.prior[id]?.[i] || 0);
  const list = Object.entries(stats.players)
    .filter(([id, p]) => !taken.has(Number(id)) && (!fits || everyone || fits(p[2])) && words.every((w) => flat(p[0] + ' ' + p[1]).includes(w)) && (!rookies || stats.proj?.[id]?.[2] !== undefined))
    .map(([id, p]) => { const j = stats.proj?.[id]; return { id: Number(id), name: p[0], mlb: p[1], pos: p[2], n: count(id), proj: j ? j[i] : null, maybe: j?.[2] !== undefined }; })
    .sort((a, b) => (current && b.n - a.n) || (b.proj ?? -1) - (a.proj ?? -1) || b.n - a.n || a.name.localeCompare(b.name)).slice(0, 60);
  const queued = new Set((queue || []).map((x) => x.id));
  return <div class="picker">
    <input class="search" type="search" placeholder="Search players or teams" aria-label="Search players" value={q} onInput={(e) => setQ(e.target.value)} />
    {drafting && <label class="check"><input type="checkbox" checked={rookies} onChange={(e) => setRookies(e.target.checked)} />Rookies and part-timers only</label>}
    {override && <label class="check"><input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} />Show every position</label>}
    <div class="card flush"><div class="cols"><span>Player</span><span>{current ? stats.season : stats.season - 1}</span><span>Proj</span>{onQueue && <span class="w-star" />}{onPick && <span class="w-act" />}</div>
    <ul class="list">{list.map((p) => <li key={p.id} class="prow"><Face mlb={p.mlb} /><div class="who"><b>{p.name}</b><small>{[p.mlb, p.pos].filter(Boolean).join(', ')}</small>{p.maybe && p.proj > 0 && <small class="maybe">if he plays regularly</small>}</div>
      <span class="num">{p.n}</span><span class="num">{p.proj ?? '–'}</span>
      {onQueue && <button type="button" class="star" disabled={!queue} aria-pressed={queued.has(p.id)} aria-label={`Put ${p.name} on deck`} onClick={() => onQueue({ id: p.id, name: p.name, type, ...(homeSpot(p.pos) ? { slot: homeSpot(p.pos) } : {}) })}><Icon name="star" /></button>}
      {onPick && <Btn kind="mini primary" aria-label={`${action} ${p.name}`} onClick={() => onPick(p)}>{action}</Btn>}</li>)}</ul>
    {!list.length && <Empty title="No players found">Check the spelling, or try just a last name.</Empty>}</div>
  </div>;
}

// Falls back to the front page when there is nowhere to go back to, such as a fresh launch.
function goBack() { if (history.length > 1) history.back(); else location.hash = '/'; }
