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
export function PlayerPicker({ stats, taken, type, onPick, action = 'Add' }) {
  const [q, setQ] = useState('');
  const i = type === 'hr' ? 0 : 1, words = flat(q).split(/\s+/).filter(Boolean);
  if (!stats) return <Loading text="Loading players" />;
  const now = {};
  for (const [id, ev] of Object.entries(stats.events)) now[id] = ev.reduce((s, e) => s + e[i + 1], 0);
  const begun = !!stats.lastDay;
  const list = Object.entries(stats.players)
    .filter(([id, p]) => !taken.has(Number(id)) && words.every((w) => flat(p[0] + ' ' + p[1]).includes(w)))
    .map(([id, p]) => ({ id: Number(id), name: p[0], mlb: p[1], pos: p[2], last: stats.prior[id]?.[i] || 0, now: now[id] || 0 }))
    .sort((a, b) => b.now + b.last - a.now - a.last || a.name.localeCompare(b.name)).slice(0, 60);
  return <div>
    <input class="search" type="search" placeholder="Search players or teams" aria-label="Search players" value={q} onInput={(e) => setQ(e.target.value)} />
    <div class="cols"><span>Player</span><span>{stats.season - 1} {type.toUpperCase()}</span>{begun && <span>{stats.season}</span>}<span /></div>
    <ul class="list">{list.map((p) => <li key={p.id} class="prow"><div class="who"><b>{p.name}</b><small>{[p.mlb, p.pos].filter(Boolean).join(' · ')}</small></div>
      <span class="num">{p.last}</span>{begun && <span class="num">{p.now}</span>}
      <Btn kind="mini gold" aria-label={`${action} ${p.name}`} onClick={() => onPick(p)}>{action}</Btn></li>)}</ul>
    {!list.length && <Empty title="No players found">Check the spelling, or try just a last name.</Empty>}
  </div>;
}
