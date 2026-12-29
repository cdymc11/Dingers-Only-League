import { Ballpark } from '../ballpark.jsx';
import { useEffect, useState } from 'preact/hooks';
import * as db from '../db.js';
import { baseballToday } from '../lib/mlb.js';
import { Btn, Icon, Field, Loading, Sheet, Tiles, Top, toast, useSave } from '../ui.jsx';

const go = (p) => { location.hash = p; };
const Logo = ({ children }) => <header class="top hero"><svg viewBox="0 0 320 90" aria-hidden="true"><path d="M8 84C70 20 150-6 246 30" fill="none" stroke="var(--navy)" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 11" /><circle cx="264" cy="38" r="16" fill="#fff" stroke="var(--navy)" stroke-width="2" /><path d="M255 27c6 7 6 16 0 23M273 27c-6 7-6 16 0 23" fill="none" stroke="var(--red)" stroke-width="2" /></svg><h1>Dingers Only</h1>{children}</header>;

const GoogleG = () => <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>;

export function Welcome({ invite, onUser }) {
  const [mode, setMode] = useState(invite ? 'up' : 'in');
  const [f, setF] = useState({ name: '', email: '', pw: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  useEffect(() => { db.googleReady().then(setGoogle, () => {}); }, []);
  const withGoogle = async () => {
    setErr(''); setBusy(true);
    try { await db.signInGoogle(); } catch (x) { setErr(db.friendly(x)); }
    setBusy(false);
  };
  const inp = (k) => ({ value: f[k], onInput: (e) => setF({ ...f, [k]: e.target.value }) });
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      if (mode === 'up') { await db.signUp(f.name, f.email, f.pw); onUser(f.name.trim()); }
      else if (mode === 'in') await db.signIn(f.email, f.pw);
      else { await db.resetPassword(f.email); toast('If that email has an account, a reset link is on its way.'); setMode('in'); }
    } catch (x) { setErr(db.friendly(x)); }
    setBusy(false);
  };
  const t = { in: 'Sign in', up: 'Create account', reset: 'Send reset link' }[mode];
  return <><Logo><p>{invite ? 'You’ve been invited to a league. Make an account and pick your team.' : 'Fantasy baseball with your friends. Home runs and hit-by-pitches, nothing else.'}</p></Logo><main class="gate">
    <form class="card" onSubmit={submit}><h2>{t}</h2>
      {google && mode !== 'reset' && <><button type="button" class="btn google wide" disabled={busy} onClick={withGoogle}><GoogleG />Continue with Google</button><div class="or"><span>or use email</span></div></>}
      {mode === 'up' && <Field label="Your name" hint="This is what your league will see."><input required maxLength={30} autocomplete="name" {...inp('name')} /></Field>}
      <Field label="Email"><input required type="email" autocomplete="email" inputmode="email" {...inp('email')} /></Field>
      {mode !== 'reset' && <Field label="Password" hint={mode === 'up' ? 'At least 6 characters.' : null}><input required type="password" minLength={6} autocomplete={mode === 'up' ? 'new-password' : 'current-password'} {...inp('pw')} /></Field>}
      {err && <p class="err" role="alert">{err}</p>}
      <button class="btn primary wide" disabled={busy}>{busy ? 'One moment…' : t}</button>
      <div class="links">
        {mode !== 'in' && <button type="button" onClick={() => { setMode('in'); setErr(''); }}>I have an account</button>}
        {mode !== 'up' && <button type="button" onClick={() => { setMode('up'); setErr(''); }}>Create an account</button>}
        {mode === 'in' && <button type="button" onClick={() => { setMode('reset'); setErr(''); }}>Forgot password</button>}
      </div>
    </form></main><Ballpark /></>;
}

export function Join({ code }) {
  const [inv, setInv] = useState(undefined);
  const [busy, run] = useSave();
  useEffect(() => { db.lookUpInvite(db.cleanCode(code || '')).then(setInv, () => setInv(null)); }, [code]);
  if (inv === undefined) return <Loading text="Checking your invite" />;
  return <><Logo /><main class="gate"><div class="card">
    {inv ? <><h2>Join {inv.name}?</h2><p>You’ll pick your team next.</p>
      <Btn kind="primary wide" busy={busy} onClick={() => run(async () => go(`/l/${await db.joinLeague(db.cleanCode(code))}/overview`))}>Join league</Btn></>
      : <><h2>This invite isn’t active</h2><p>Your commissioner may have reset it. Ask them for a new link.</p></>}
    <Btn kind="wide" onClick={() => go('/')}>Go to my leagues</Btn></div></main><Ballpark /></>;
}

export function Home({ user, leagues }) {
  const [sheet, setSheet] = useState(null);
  return <><Logo /><main class="page">
    <div class="head"><h2>Your leagues</h2><button type="button" class="link" onClick={() => go('/account')}>Account</button></div>
    {leagues.length ? <ul class="list card flush">{leagues.map((l) => <li key={l.id}><button type="button" class="nav-row" onClick={() => go(`/l/${l.id}/overview`)}><b>{l.name}</b><Icon name="go" /></button></li>)}</ul>
      : <div class="card"><h3>No leagues yet</h3><p>Start one and invite your friends, or join with a code from your commissioner.</p></div>}
    <div class="row-btns"><Btn kind="primary" onClick={() => setSheet('new')}>Start a league</Btn><Btn onClick={() => setSheet('join')}>Join with a code</Btn></div>
    {sheet === 'new' && <NewLeague onClose={() => setSheet(null)} />}
    {sheet === 'join' && <JoinCode onClose={() => setSheet(null)} />}
  </main><Ballpark /></>;
}

function JoinCode({ onClose }) {
  const [code, setCode] = useState('');
  return <Sheet title="Join a league" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); go(`/join/${db.cleanCode(code)}`); }}>
    <Field label="Invite code or link"><input required autocapitalize="characters" autocomplete="off" value={code} onInput={(e) => setCode(e.target.value)} /></Field>
    <button class="btn primary wide" disabled={!db.cleanCode(code)}>Continue</button></form></Sheet>;
}

function NewLeague({ onClose }) {
  const today = baseballToday(), year = Number(today.slice(0, 4)), next = today.slice(5) >= '10-01' ? year + 1 : year;
  const [f, setF] = useState({ name: '', teamCount: 8, season: next });
  const [busy, run] = useSave();
  return <Sheet title="Start a league" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); run(async () => go(`/l/${await db.createLeague({ ...f, name: f.name.trim() })}/overview`)); }}>
    <Field label="League name"><input required maxLength={40} value={f.name} onInput={(e) => setF({ ...f, name: e.target.value })} /></Field>
    <div class="field"><span>Teams</span><div class="stepper"><Btn aria-label="Fewer teams" disabled={f.teamCount <= 2} onClick={() => setF({ ...f, teamCount: f.teamCount - 1 })}><Icon name="minus" /></Btn><Tiles n={f.teamCount} /><Btn aria-label="More teams" disabled={f.teamCount >= 20} onClick={() => setF({ ...f, teamCount: f.teamCount + 1 })}><Icon name="plus" /></Btn></div></div>
    <Field label="Season" hint={f.season === next ? null : 'Practice league: uses the finished season’s real stats, good for a mock draft.'}><select value={f.season} onChange={(e) => setF({ ...f, season: Number(e.target.value) })}><option value={next}>{next}</option><option value={next - 1}>{next - 1} (practice)</option></select></Field>
    <p class="muted">Starts with 7 HR players and 1 HBP player per team, 1 point each. You can change all of it later.</p>
    <button class="btn primary wide" disabled={busy}>{busy ? 'Creating…' : 'Create league'}</button></form></Sheet>;
}

export function Account({ user, leagues, onRename }) {
  const [name, setName] = useState(user.name || '');
  const [del, setDel] = useState(false);
  const [pw, setPw] = useState('');
  const [busy, run] = useSave();
  const ids = leagues.map((l) => l.id);
  return <><Top title="Account" back /><main class="page">
    <form class="card" onSubmit={(e) => { e.preventDefault(); run(async () => { await db.renameMe(name.trim(), ids); onRename(name.trim()); }, 'Name saved'); }}>
      <Field label="Your name"><input required maxLength={30} value={name} onInput={(e) => setName(e.target.value)} /></Field>
      <p class="muted">Signed in as {user.email}. Your league can’t see your email.</p>
      <button class="btn primary" disabled={busy || !name.trim() || name.trim() === user.name}>Save name</button></form>
    <ul class="list card flush"><li><a class="nav-row" href="#/alerts"><b>Notifications</b><Icon name="go" /></a></li></ul>
    <div class="card"><Btn kind="wide" onClick={() => { go('/'); db.logOut(); }}>Sign out</Btn><Btn kind="wide quiet-danger" onClick={() => setDel(true)}>Delete my account</Btn></div>
    {del && <Sheet title="Delete your account?" onClose={() => setDel(false)}><form onSubmit={(e) => { e.preventDefault(); run(() => db.deleteAccount(pw, ids), 'Account deleted'); }}>
      <p>This removes you from every league and can’t be undone. Your teams stay so someone else can take over.</p>
      {db.hasPassword() ? <Field label="Enter your password to confirm"><input type="password" required autocomplete="current-password" value={pw} onInput={(e) => setPw(e.target.value)} /></Field> : <p class="muted">Google will ask you to confirm it’s you.</p>}
      <button class="btn danger wide" disabled={busy}>{busy ? 'Deleting…' : 'Delete account'}</button></form></Sheet>}
  </main><Ballpark /></>;
}
