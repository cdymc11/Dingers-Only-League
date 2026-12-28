import { useEffect, useRef, useState } from 'preact/hooks';
import { friendly } from './db.js';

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

export function Seg({ value, onChange, options, label }) {
  return <div class="seg" role="group" aria-label={label}>{options.map(([v, t]) =>
    <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>;
}

export function Sheet({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current; d.showModal();
    document.body.classList.add('locked');
    return () => { document.body.classList.remove('locked'); d.close(); };
  }, []);
  return <dialog ref={ref} class="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}>
    <div class="sheet-in"><header><h2>{title}</h2><button type="button" class="x" aria-label="Close" onClick={onClose}>✕</button></header>{children}</div>
  </dialog>;
}

export function Confirm({ title, text, action, danger, onYes, onClose }) {
  const [busy, run] = useSave();
  return <Sheet title={title} onClose={onClose}><p>{text}</p>
    <div class="row-btns"><Btn onClick={onClose}>Cancel</Btn><Btn kind={danger ? 'danger' : 'gold'} busy={busy} onClick={async () => (await run(onYes)) && onClose()}>{action}</Btn></div></Sheet>;
}

export const Badge = ({ team, size = '' }) => <span class={'emblem ' + size} style={{ background: team?.color || '#334' }} aria-hidden="true">{team?.emblem || '⚾'}</span>;

// Hand-hung scoreboard numbers.
export const Tiles = ({ n, small }) => <span class={'tiles' + (small ? ' small' : '')} aria-label={String(n)}>{String(n).split('').map((c, i) => <i key={i} class={c === '.' ? 'dot' : ''} aria-hidden="true">{c}</i>)}</span>;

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
export function PlayerPicker({ stats, taken, type, onPick, action = 'Add', drafting, queue, onQueue }) {
  const [q, setQ] = useState('');
  const [rookies, setRookies] = useState(false);
  const i = type === 'hr' ? 0 : 1, words = flat(q).split(/\s+/).filter(Boolean);
  if (!stats) return <Loading text="Loading players" />;
  const current = !drafting && !!stats.lastDay;
  const count = (id) => (current ? (stats.events[id] || []).reduce((s, e) => s + e[i + 1], 0) : stats.prior[id]?.[i] || 0);
  const list = Object.entries(stats.players)
    .filter(([id, p]) => !taken.has(Number(id)) && words.every((w) => flat(p[0] + ' ' + p[1]).includes(w)) && (!rookies || stats.proj?.[id]?.[2] !== undefined))
    .map(([id, p]) => { const j = stats.proj?.[id]; return { id: Number(id), name: p[0], mlb: p[1], pos: p[2], n: count(id), proj: j ? j[i] : null, maybe: j?.[2] !== undefined }; })
    .sort((a, b) => (current && b.n - a.n) || (b.proj ?? -1) - (a.proj ?? -1) || b.n - a.n || a.name.localeCompare(b.name)).slice(0, 60);
  const queued = new Set((queue || []).map((x) => x.id));
  return <div>
    <input class="search" type="search" placeholder="Search players or teams" aria-label="Search players" value={q} onInput={(e) => setQ(e.target.value)} />
    {drafting && <label class="check"><input type="checkbox" checked={rookies} onChange={(e) => setRookies(e.target.checked)} />Rookies and part-timers only</label>}
    <div class="cols"><span>{type.toUpperCase()}</span><span>{current ? stats.season : stats.season - 1}</span><span>Proj</span>{onQueue && <span style={{ minWidth: 40 }} />}{onPick && <span style={{ minWidth: 58 }} />}</div>
    <ul class="list">{list.map((p) => <li key={p.id} class="prow"><div class="who"><b>{p.name}</b><small>{[p.mlb, p.pos].filter(Boolean).join(' · ')}</small>{p.maybe && p.proj > 0 && <small class="maybe">if he plays regularly</small>}</div>
      <span class="num">{p.n}</span><span class="num">{p.proj ?? '–'}</span>
      {onQueue && <button type="button" class="star" disabled={!queue} aria-pressed={queued.has(p.id)} aria-label={`Queue ${p.name}`} onClick={() => onQueue({ id: p.id, name: p.name, type })}>{queued.has(p.id) ? '★' : '☆'}</button>}
      {onPick && <Btn kind="mini gold" aria-label={`${action} ${p.name}`} onClick={() => onPick(p)}>{action}</Btn>}</li>)}</ul>
    {!list.length && <Empty title="No players found">Check the spelling, or try just a last name.</Empty>}
  </div>;
}

// Falls back to the front page when there is nowhere to go back to, such as a fresh launch.
export const Back = () => <button type="button" class="link back" onClick={() => (history.length > 1 ? history.back() : (location.hash = '/'))}>‹ Back</button>;
