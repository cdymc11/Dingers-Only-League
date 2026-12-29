import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import '@fontsource-variable/roboto-condensed';
import '@fontsource-variable/libre-franklin';
import '@fontsource/yellowtail';
import './styles.css';
import * as db from './db.js';
import { Loading, Toasts, toast } from './ui.jsx';
import { Welcome, Home, Join, Account } from './pages/account.jsx';
import { Alerts } from './pages/alerts.jsx';
import { League } from './pages/league.jsx';

export const go = (path) => { location.hash = path; };

function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [r, set] = useState(read);
  useEffect(() => { const f = () => { set(read()); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}

function App() {
  const [user, setUser] = useState(undefined);
  const [leagues, setLeagues] = useState(null);
  const route = useRoute();
  useEffect(() => db.watchUser((u) => setUser(u ? { uid: u.uid, name: u.displayName, email: u.email } : null)), []);
  useEffect(() => {
    if (!user?.uid) { setLeagues(null); return; }
    return db.watchMyLeagues(user.uid, setLeagues, (e) => { setLeagues([]); toast(db.friendly(e), true); });
  }, [user?.uid]);

  if (user === undefined) return <Loading text="Warming up" />;
  const [page, a, b, c, e] = route;
  // An invite link survives sign-up: the address stays put until they're in.
  if (!user) return <Welcome invite={page === 'join' ? a : null} onUser={(name) => setUser((u) => u && { ...u, name })} />;
  if (page === 'join') return <Join key={a} code={a} />;
  if (!leagues) return <Loading text="Finding your leagues" />;
  if (page === 'account') return <Account user={user} leagues={leagues} onRename={(name) => setUser((u) => ({ ...u, name }))} />;
  if (page === 'alerts') return <Alerts />;
  if (page === 'l' && a) return <League key={a} id={a} tab={b || 'overview'} arg={c} sub={e} user={user} leagues={leagues} />;
  return <Home user={user} leagues={leagues} />;
}
navigator.serviceWorker?.addEventListener('message', (e) => { if (/^#\/l\//.test(e.data?.go)) location.hash = e.data.go; });
render(<><App /><Toasts /></>, document.getElementById('app'));
