import { useEffect, useState } from 'preact/hooks';
import * as push from '../push.js';
import { Btn, Loading, Seg, useSave } from '../ui.jsx';

const HELP = {
  install: ['Add the app to your home screen first', 'iPhones only allow notifications from home screen apps. In Safari, tap Share, then Add to Home Screen. Open Dingers from the new icon and come back to this page.'],
  unsupported: ['This browser can’t show notifications', 'Try Chrome on Android, or Safari on an iPhone running iOS 16.4 or later.'],
  blocked: ['Notifications are blocked', 'You said no earlier, so your phone won’t let the app ask again. Allow notifications for Dingers in your phone or browser settings, then come back.'],
};

export function Alerts() {
  const [state, setState] = useState(null);
  const [mode, setMode] = useState('mine');
  const [busy, run] = useSave();
  const check = () => push.pushState().then((s) => { setState(s); if (s.mode) setMode(s.mode); }, () => setState('off'));
  useEffect(() => { check(); }, []);
  const on = !!state?.mode;
  const change = async (m) => { const was = mode; setMode(m); if (on && !(await run(() => push.setMode(m), 'Saved'))) setMode(was); };
  if (!state) return <Loading text="Checking this phone" />;
  return <main class="page"><button type="button" class="link back" onClick={() => history.back()}>‹ Back</button><h1 class="title">Notifications</h1>
    {HELP[state] ? <div class="card"><h2>{HELP[state][0]}</h2><p>{HELP[state][1]}</p></div> : <div class="card">
      <p>Get a buzz when a player homers, or when an HBP player gets plunked.</p>
      <div class="field"><span>Tell me about</span><Seg label="Tell me about" value={mode} onChange={change} options={[['mine', 'My players'], ['league', 'The whole league']]} /></div>
      {on ? <><p class="note">On for this phone. If you just turned it on, a confirmation arrives within an hour or two.</p><Btn kind="wide" busy={busy} onClick={async () => { await run(push.turnOff, 'Notifications off'); check(); }}>Turn off</Btn></>
        : <Btn kind="gold wide" busy={busy} onClick={async () => { await run(() => push.turnOn(mode), 'Notifications on'); check(); }}>{busy ? 'Turning on…' : 'Turn on notifications'}</Btn>}
      <p class="muted">Alerts usually run 5 to 30 minutes behind the game, sometimes longer. Turn them on separately on each phone you use.</p></div>}
  </main>;
}
