// Full walk-through on a phone-sized screen, against local emulators. Run: npm run test:e2e
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const assert = require('assert');
const SHOTS = process.env.SHOTS;
const iso = (n) => new Date(Date.now() - 6 * 3600e3 + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const today = iso(0);

const names = ['Ace Hammer', 'Beau Longball', 'Cruz Moonshot', 'Dex Upperdeck', 'Eli Fencer', 'Finn Tater', 'Gio Bomba', 'Hank Yardley', 'Ivan Plunk', 'Jose Peña', 'Kip Bruiser', 'Lou Bruise', 'Max Welt', 'Ned Crowder', 'Obi Slugger', 'Pat Warning-Track'];
const stats = { season: 2027, updated: new Date().toISOString(), seasonStart: iso(-20), seasonEnd: iso(150), lastDay: iso(-1), players: {}, prior: {}, events: {}, proj: {} };
names.forEach((n, i) => { const id = 100 + i; stats.players[id] = [n, ['NYY', 'BOS', 'LAD', 'SEA'][i % 4], ['SS', 'SS', 'C', 'CF', 'SS', 'LF', 'C', 'C', 'DH', '2B', 'RF', '2B', 'LF', 'P', '2B', '1B'][i]]; stats.prior[id] = [40 - i * 2, i]; stats.proj[id] = i === 14 ? [15, 3, 0.4] : [38 - i * 2, i];
  stats.events[id] = Array.from({ length: 20 }, (_, d) => [iso(d - 20), (d + i) % (3 + (i % 4)) ? 0 : 1, (d + i) % 9 ? 0 : 1]).filter((e) => e[1] || e[2]); });
const detail = { season: 2027, splits: { 100: { h: [50, 45, 5, 1], a: [40, 35, 2, 2], vl: [30, 25, 0, 0], vr: [60, 55, 7, 3] } }, hr: { 100: stats.events[100].filter((e) => e[1]).map(([d], i) => [d, 390 + i * 10, 104, 'Slider', 'Test Pitcher', 3]), 101: [[iso(-19), null, null, '', '', null]] } };
const team = (a, s) => ({ team: { abbreviation: a }, score: s });

(async () => {
  const srv = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort', '--host', '127.0.0.1'], { detached: true, stdio: 'ignore' });
  const browser = await chromium.launch();
  const errs = [], crashes = [];
  let step = 'start', pages = [], noDetail = false;
  try {
    await new Promise((r) => setTimeout(r, 1500));
    const person = async (who) => {
      const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      await c.route('**/2027.json', (r) => r.fulfill({ json: stats }));
      await c.route('**/2027-detail.json', (r) => (noDetail ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ json: detail })));
      await c.route('https://statsapi.mlb.com/**', (r) => { const u = r.request().url();
        if (u.includes('boxscore')) return r.fulfill({ json: { teams: { away: { players: { a: { person: { id: 100 }, stats: { batting: { homeRuns: 2, hitByPitch: 0 } } } } }, home: {} } } });
        const live = u.includes(today);
        return r.fulfill({ json: { dates: live ? [{ games: [{ gamePk: 1, gameType: 'R', officialDate: today, gameDate: new Date().toISOString(), status: { abstractGameState: 'Live', detailedState: 'In Progress' }, linescore: { currentInning: 7, inningState: 'Bottom' }, teams: { away: team('NYY', 5), home: team('BOS', 3) } }] }] : [] } }); });
      await c.grantPermissions(['notifications'], { origin: 'http://127.0.0.1:4173' });
      // The test browser has no push network, so stand in for the phone's part.
      await c.addInitScript(() => { const sub = () => (localStorage.sub ? { endpoint: 'https://fcm.googleapis.com/test', toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/test', keys: { p256dh: 'a', auth: 'b' } }), unsubscribe: async () => { delete localStorage.sub; return true; } } : null);
        PushManager.prototype.subscribe = async () => { localStorage.sub = 1; return sub(); }; PushManager.prototype.getSubscription = async () => sub(); Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); Notification.requestPermission = async () => 'granted'; });
      await c.addInitScript({ path: __dirname + '/deaf.js' });
      const p = await c.newPage(); pages.push(p);
      await (await c.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34 } }); p.setDefaultTimeout(9000);
      p.on('pageerror', (e) => { errs.push(`${who}: ${e.message}`); if (!e.message.includes('sessionStorage')) crashes.push(e.message); });
      p.on('console', (m) => (m.type() === 'error' || m.text().includes('retry')) && errs.push(`${who} console: ${m.text().slice(0, 300)}`));
      return p;
    };
    // An iPhone's clock covers the top 59px and its home bar the bottom 34px. Every control must be
    // reachable outside those, and nothing may cover it.
    let checked = 0; const untappable = [];
    const tappable = async (p, n) => {
      await p.evaluate(() => Promise.all([...document.querySelectorAll('dialog[open]')].flatMap((d) => d.getAnimations()).map((x) => x.finished))); // let pop-ups finish sliding in
      const r = await p.evaluate(() => {
        const y = scrollY, dlg = [...document.querySelectorAll('dialog[open]')].at(-1), bad = [], boxes = dlg ? [[dlg, dlg.scrollTop]] : [];
        const els = [...(dlg || document).querySelectorAll('button, a[href], input, select, textarea')].filter((e) => !e.disabled && e.getClientRects().length);
        for (const e of els) {
          e.scrollIntoView({ block: 'center', behavior: 'instant' });
          const b = e.getBoundingClientRect(), x = b.left + b.width / 2, m = b.top + b.height / 2, hit = document.elementFromPoint(x, m);
          const name = (e.getAttribute('aria-label') || e.innerText || e.name || e.type).slice(0, 30);
          if (b.top < 59 || b.bottom > innerHeight - 34 && b.height < 300) bad.push(`${name}: ${Math.round(b.top)} to ${Math.round(b.bottom)}`);
          else if (!hit || !(e.contains(hit) || hit.contains(e))) bad.push(`${name}: covered by ${hit?.className || hit?.tagName}`);
        }
        for (const [b, t] of boxes) b.scrollTop = t; scrollTo({ top: y, behavior: 'instant' });
        return { n: els.length, bad };
      });
      checked += r.n; untappable.push(...r.bad.map((b) => `${n} | ${b}`));
    };
    const shot = async (p, n) => { await tappable(p, n); const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(over <= 0, `${n} scrolls sideways by ${over}px`); if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.png` }); };
    const btn = (p, name, exact = true) => p.getByRole('button', { name, exact });
    const signup = async (p, name) => { await p.getByLabel('Your name').fill(name); await p.getByLabel('Email').fill(`${name.toLowerCase()}@example.com`); await p.getByLabel('Password').fill('secret12'); await p.locator('form .btn.primary').click(); };

    step = 'sign up and create'; const boss = await person('boss');
    await boss.goto('http://127.0.0.1:4173/'); await shot(boss, '01-signin');
    await btn(boss, 'Create an account').click(); await signup(boss, 'Casey');
    await btn(boss, 'Start a league').click(); await boss.getByLabel('League name').fill('Test Dingers');
    for (let i = 0; i < 5; i++) await btn(boss, 'Fewer teams').click();
    await shot(boss, '02-new-league'); await btn(boss, 'Create league').click();
    await btn(boss, 'Take Team 1').click(); await boss.getByText('Draft day is next').waitFor(); await shot(boss, '03-predraft');

    step = 'settings before draft'; const base = boss.url().replace(/overview$/, '');
    await boss.goto(base + 'commish'); await boss.getByLabel('HR players').fill('2'); await btn(boss, 'Save settings').click(); await boss.getByText('Settings saved').waitFor(); await shot(boss, '04-commish');

    step = 'invite'; await boss.goto(base + 'people'); const code = (await boss.locator('.code').innerText()).trim(); await shot(boss, '05-invite');
    const amy = await person('amy'); await amy.goto(`http://127.0.0.1:4173/#/join/${code}`); await signup(amy, 'Amy');
    await btn(amy, 'Join league').click(); await btn(amy, 'Take Team 2').click(); await amy.getByText('Draft day is next').waitFor();
    assert(await amy.getByText('Casey').first().isVisible(), 'sees the other owner');

    step = 'edit team'; await amy.goto(base + 'team'); await btn(amy, 'Edit team').click(); await amy.getByLabel('Team name').fill('Amy’s Moonshots'); assert(await btn(amy, 'Moonshot').isDisabled(), 'another team’s logo is off limits'); await btn(amy, 'Octopus').click(); await shot(amy, '06-edit-team'); await btn(amy, 'Save team').click(); await amy.getByRole('heading', { name: 'Amy’s Moonshots', exact: true }).waitFor();

    step = 'draft'; await amy.goto(base + 'draft'); await amy.getByText('Get ready to draft').waitFor(); assert(await btn(amy, 'Continue with Google').count() === 0);
    await btn(amy, 'Put Dex Upperdeck on deck').click(); await btn(amy, 'Put Obi Slugger on deck').click(); await btn(amy, 'Put Eli Fencer on deck').click(); await shot(amy, '07a-prep');
    await btn(amy, 'On deck (3)').click(); await btn(amy, 'Move Eli Fencer up').click(); await amy.locator('.prow', { hasText: 'Eli' }).locator('.rk', { hasText: '2' }).waitFor(); await btn(amy, 'Take Obi Slugger off deck').click(); await btn(amy, 'On deck (2)').waitFor(); await shot(amy, '07b-queue');
    step = 'a star tapped the instant the page opens keeps the saved queue';
    await amy.addInitScript(() => { if (!sessionStorage.fastTap) return; const o = new MutationObserver(() => { const s = document.querySelector('.star:not(:disabled)'); if (s) { o.disconnect(); delete sessionStorage.fastTap; s.click(); } }); o.observe(document, { childList: true, subtree: true, attributes: true }); });
    await amy.evaluate(() => { sessionStorage.fastTap = 1; }); await amy.reload(); await btn(amy, 'On deck (3)').click(); await amy.waitForTimeout(800); await btn(amy, 'Take Ace Hammer off deck').click(); await btn(amy, 'On deck (2)').waitFor();
    await boss.goto(base + 'draft'); await btn(boss, 'Start the draft').click(); await btn(boss, 'Start').click();
    await boss.getByText('You’re on the clock').waitFor(); await shot(boss, '07-draft-up');
    const pick = async (p, name) => { await p.getByPlaceholder('Search players or teams').fill(name.split(' ')[1].replace('ñ', 'n')); await btn(p, `Draft ${name}`).click(); await p.getByRole('button', { name: /^Draft for/ }).click(); await p.locator('dialog').waitFor({ state: 'detached' }); };
    await btn(amy, 'Put Beau Longball on deck').waitFor(); assert.equal(await amy.getByRole('button', { name: /^Draft / }).count(), 0, 'no pick buttons out of turn'); await boss.getByRole('timer').waitFor();
    await pick(boss, names[0]); await amy.getByText('You’re on the clock').waitFor();
    assert.equal(await btn(amy, 'Draft Ace Hammer').count(), 0, 'taken player hidden');
    await pick(amy, names[9]); await boss.getByText('Team 3 is up').waitFor();
    await pick(boss, names[2]); await btn(boss, 'Undo last pick').click(); await boss.getByText('Last pick undone').waitFor(); await pick(boss, names[2]);
    await boss.getByText('Round 2, pick 1').waitFor(); await pick(boss, names[3]);
    await amy.getByText('You’re on the clock').waitFor();
    step = 'missing person gets auto-picked from queue'; await amy.goto('about:blank'); await btn(boss, 'Timer').click(); await boss.getByLabel('Time per pick').selectOption('30'); await btn(boss, 'Save timer').click(); await boss.waitForTimeout(1500); await shot(boss, '07c-timer');
    await boss.getByText('Round 2, pick 3').waitFor({ timeout: 45000 }); await btn(boss, 'Board').click(); await boss.locator('.picks-grid li', { hasText: 'Eli Fencer' }).getByText('Caught looking').waitFor(); await btn(boss, 'Players').click();
    await btn(boss, 'Timer').click(); await boss.getByLabel('Time per pick').selectOption('300'); await btn(boss, 'Save timer').click(); await boss.locator('dialog').waitFor({ state: 'detached' });
    step = 'caught looking'; await amy.goto(base + 'draft'); await amy.locator('dialog').getByText('Eli Fencer').waitFor(); await shot(amy, '07d-caught-looking'); await btn(amy, 'Got it').click(); await amy.locator('dialog').waitFor({ state: 'detached' }); await amy.reload(); await amy.getByText(/Round 2/).waitFor(); await amy.waitForTimeout(600); assert.equal(await amy.locator('dialog').count(), 0, 'only told once'); assert.equal(await boss.locator('dialog').count(), 0, 'nobody else is told');
    step = 'draft continues'; await boss.getByText('Round 2, pick 3').waitFor(); await pick(boss, names[5]);
    await boss.getByText('Round 3, pick 1').waitFor(); await btn(boss, 'HBP (1 left)').click(); await pick(boss, names[8]);
    await btn(amy, 'Board').click(); await amy.getByText('On the clock', { exact: true }).waitFor(); await shot(amy, '08-board'); await btn(amy, 'Players').click();
    await amy.getByText('You’re on the clock').waitFor(); await pick(amy, names[10]); await boss.getByText('Round 3, pick 3').waitFor(); await pick(boss, names[11]);
    await boss.getByText('Play ball!').waitFor();

    step = 'standings and live'; await boss.goto(base + 'standings'); await shot(boss, '09-standings'); await boss.getByRole('link', { name: 'Home', exact: true }).click(); await boss.getByText('Games in progress').waitFor(); await boss.locator('.board').waitFor(); await boss.getByText('Hammer goes deep twice').waitFor(); await shot(boss, '09b-overview'); await boss.goto(base + 'standings');
    const pts = async (p, name) => Number(await p.locator('.board li', { hasText: name }).locator('.tiles').innerText());
    const before = await pts(boss, 'Team 1');
    const expect = [[0, 1], [5, 1], [8, 2]].reduce((s, [i, k]) => s + stats.events[100 + i].reduce((a, e) => a + e[k], 0), 2);
    assert.equal(before, expect, 'live homers added to season total');
    await boss.goto(base + 'recent'); await boss.getByText('Ace Hammer 2 HR').waitFor(); await shot(boss, '10-recent');

    step = 'menu highlights the right button'; for (const [t, name] of [['overview', 'Home'], ['recent', 'Scores'], ['standings', 'Home'], ['history', 'Home'], ['team', 'My team'], ['players', 'Players'], ['longest', 'Players'], ['league', 'League'], ['moves', 'League'], ['draft', 'League'], ['commish', 'League']]) { await boss.goto(base + t); await boss.locator('.tabs [aria-current=page]', { hasText: name }).waitFor(); }
    step = 'move'; await boss.goto(base + 'commish'); await btn(boss, 'Make moves').click();
    await boss.locator('select').first().selectOption({ label: 'Team 1' }); await boss.getByLabel('Dropping').selectOption({ label: 'Ace Hammer (HR)' });
    await boss.getByLabel('Takes effect').fill(iso(-3)); await btn(boss, 'Add Hank Yardley').click(); await btn(boss, 'Make the move').click(); await boss.getByText('Hank Yardley in, Ace Hammer out').waitFor(); await shot(boss, '11-moves');
    await boss.goto(base + 'standings'); const hr = (i, f) => stats.events[100 + i].filter(f).reduce((a, e) => a + e[1], 0);
    const moved = expect - 2 - hr(0, (e) => e[0] >= iso(-3)) + hr(7, (e) => e[0] >= iso(-3));
    await boss.waitForTimeout(300); assert.equal(await pts(boss, 'Team 1'), moved, 'dropped frozen, added from zero');
    await boss.goto(base + 'team'); await boss.getByText(/dropped/).first().waitFor(); await shot(boss, '12-team');
    { const hrs = await boss.locator('ul.list').first().locator('.who b').allInnerTexts(); assert.equal(hrs[0], 'Ace Hammer', 'first pick stays first'); assert.equal(hrs.at(-1), 'Hank Yardley', 'new player is last: ' + hrs); }
    await boss.goto(base + 'commish'); await btn(boss, 'Make moves').click(); await btn(boss, 'Undo Hank Yardley for Ace Hammer').click(); await btn(boss, 'Undo move').click(); await boss.getByText('No calls to the bullpen').waitFor();
    await boss.goto(base + 'standings'); assert.equal(await pts(boss, 'Team 1'), expect, 'undo restores');
    step = 'one player, two teams'; const t3 = await pts(boss, 'Team 3'); await boss.goto(base + 'commish'); await btn(boss, 'Make moves').click();
    const swap = async (team, out, day, inn) => { await boss.locator('select').first().selectOption({ label: team }); await boss.getByLabel('Dropping').selectOption(out); await boss.getByLabel('Takes effect').fill(day); await btn(boss, `Add ${inn}`).click(); await btn(boss, 'Make the move').click(); };
    const gone = () => boss.locator('dialog').waitFor({ state: 'detached' });
    await swap('Team 1', { label: 'Ace Hammer (HR)' }, iso(-3), 'Hank Yardley'); await gone();
    await swap('Team 3', { index: 1 }, iso(-5), 'Ace Hammer'); await boss.getByText(/Ace Hammer was on Team 1 through .* Pick .* or later/).waitFor(); await shot(boss, '11a-overlap'); await btn(boss, 'Cancel').click();
    await boss.getByLabel('Takes effect').fill(iso(-3)); await btn(boss, 'Add Ace Hammer').click(); await btn(boss, 'Make the move').click(); await gone();
    await swap('Team 3', { label: 'Ace Hammer (HR)' }, iso(-4), 'Obi Slugger'); await boss.getByText(/Ace Hammer joined Team 3 on/).waitFor(); await btn(boss, 'Cancel').click();
    await boss.getByLabel('Takes effect').fill(iso(-1)); await btn(boss, 'Add Obi Slugger').click(); await btn(boss, 'Make the move').click(); await gone();
    await btn(boss, 'Undo Hank Yardley for Ace Hammer').click(); await btn(boss, 'Undo move').click(); await boss.getByText(/Ace Hammer was on Team 3 through .* count those days twice/).waitFor(); await btn(boss, 'Cancel').click();
    await btn(boss, 'Teams').click(); await btn(boss, /^.*Team 1/).click(); await btn(boss, 'Add HR player').click(); await btn(boss, 'Add Ace Hammer').click(); await boss.getByText(/Ace Hammer was on Team 3 .* Use Make moves instead/).waitFor(); await btn(boss, 'Close').click(); await btn(boss, 'Close').click();
    await boss.goto(base + 'standings'); await boss.waitForTimeout(300); assert.equal(await pts(boss, 'Team 1'), moved, 'team 1 keeps only its own days');
    await boss.goto(base + 'commish'); await btn(boss, 'Make moves').click(); for (const n of [/^Undo Obi Slugger/, /^Undo Ace Hammer for/, /^Undo Hank Yardley/]) { await btn(boss, n).click(); await btn(boss, 'Undo move').click(); await gone(); }
    await boss.goto(base + 'standings'); await boss.waitForTimeout(300); assert.deepEqual([await pts(boss, 'Team 1'), await pts(boss, 'Team 3')], [expect, t3], 'undone in order');

    step = 'scoring change'; await boss.goto(base + 'commish'); await boss.getByLabel('Points per HR').fill('2'); await boss.getByLabel('1st', { exact: true }).check(); await boss.getByLabel('2nd', { exact: true }).uncheck(); await boss.getByLabel('3rd (last)').scrollIntoViewIfNeeded(); await shot(boss, '20-places'); await btn(boss, 'Save settings').click(); await btn(boss, 'Save changes').click(); await boss.locator('dialog').waitFor({ state: 'detached' });
    await btn(boss, 'Teams').click(); await btn(boss, /^.*Team 3/).click(); await boss.getByLabel('Score adjustment').fill('-3'); await boss.getByLabel('Reason').fill('Late to the draft'); await shot(boss, '13-commish-team'); await btn(boss, 'Save team').click(); await boss.getByText('Team saved').waitFor();
    await amy.goto(base + 'standings'); await amy.waitForTimeout(400); assert.equal(await pts(amy, 'Team 1'), expect * 2 - stats.events[108].reduce((a, e) => a + e[2], 0), 'amy sees new scoring');

    step = 'notifications'; await amy.goto(base + 'league'); await amy.getByRole('link', { name: 'Notifications' }).click(); await btn(amy, 'Turn on notifications').waitFor(); await shot(amy, '18-alerts');
    await btn(amy, 'Turn on notifications').click(); await amy.getByText('aren’t ready yet').waitFor();
    const saved = await fetch('http://127.0.0.1:8080/v1/projects/demo-dingers/databases/(default)/documents/config/push', { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { publicKey: { stringValue: 'KEY' } } }) }); assert(saved.ok);
    await btn(amy, 'Turn on notifications').click(); await amy.getByText('On for this phone').waitFor(); await btn(amy, 'The whole league').click(); await amy.getByText('Saved').waitFor(); await shot(amy, '19-alerts-on');
    await amy.reload(); await amy.getByText('On for this phone').waitFor(); assert.equal(await btn(amy, 'The whole league').getAttribute('aria-pressed'), 'true');
    await btn(amy, 'Turn off').click(); await btn(amy, 'Turn on notifications').waitFor();
    await amy.goto(base + 'rules'); await amy.getByText('1st and last').waitFor();
    step = 'other pages'; for (const [t, text] of [['overview', 'Test Dingers'], ['players', 'Players'], ['projected', 'Test Dingers'], ['recent', 'Scores'], ['moves', 'All moves'], ['history', 'Test Dingers'], ['rules', 'Rules'], ['league', 'League']]) { await amy.goto(base + t); await amy.getByRole('heading', { name: text, exact: true }).waitFor(); await shot(amy, `14-${t}`); }
    await amy.goto(base + 'team'); await amy.getByRole('link', { name: 'Stats' }).click(); await amy.getByText('Points by month').waitFor(); await shot(amy, '14-team-stats'); await amy.goto(base + 'standings'); await btn(amy, 'Last 30 days').click(); await amy.getByText('This doesn’t decide').waitFor(); await shot(amy, '14-month');
    assert.equal(await amy.getByText('Commissioner', { exact: true }).count(), 0, 'no commissioner link for members');
    await amy.goto(base + 'commish'); await amy.getByText('Commissioner only').waitFor();
    await amy.goto(base + 'players'); await amy.getByRole('button', { name: /Ace Hammer/ }).click(); await amy.getByText('Game log').waitFor(); await amy.locator('dialog').getByText('On pace for').waitFor(); await amy.locator('dialog').getByText('At-bats per HR').waitFor(); await amy.getByText('Longest wait between HRs').waitFor(); await amy.getByText('HR, 450 ft off Test Pitcher').waitFor(); await shot(amy, '15-player'); await btn(amy, 'Close').click();
    step = 'sort players'; await amy.goto(base + 'players'); const first = () => amy.locator('.list li').first().innerText();
    const sortBy = async (l) => { await amy.getByLabel('Sort by').selectOption({ label: l }); await amy.locator('.sorted').waitFor(); };
    await sortBy('Longest HR'); assert.match(await first(), /Ace Hammer[^]*4\d\d$/); await shot(amy, '26-sorted'); await sortBy('At-bats per HR'); assert.match(await first(), /Ace Hammer[^]*\n11\.4$/); await sortBy('Last season'); assert.match(await first(), /Ace Hammer[^]*40$/);
    { const m = amy.locator('optgroup[label="By month"] option'); assert(await m.count() > 0); await sortBy(await m.last().innerText()); assert.equal(await amy.locator('.list li').count(), 6, 'every HR player in the league'); }
    await btn(amy, 'All MLB').click(); await sortBy('Off righties'); assert.equal(await amy.locator('.list li').count(), 1, 'only players with splits'); await btn(amy, 'HBP', true).click(); await sortBy('Trips per HBP'); await btn(amy, 'Available').click(); await sortBy('Last season'); assert.doesNotMatch(await amy.locator('.list').innerText(), /Ace Hammer/);
    step = 'longest dingers'; await amy.goto(base + 'players'); await amy.locator(`a[href$="/longest"]`).click(); await amy.locator('.subtabs [aria-current]', { hasText: 'Longest dingers' }).waitFor(); await amy.getByText('450').waitFor(); assert.equal(await amy.locator('.list li').count(), 7, 'only measured homers'); await shot(amy, '25-longest'); await btn(amy, 'All MLB').click(); await amy.getByText('NYY,', { exact: false }).first().waitFor();
    step = 'extras missing'; noDetail = true; await amy.goto(base + 'players'); await amy.reload(); await amy.getByRole('button', { name: /Ace Hammer/ }).click(); await amy.locator('dialog').getByText('On pace for').waitFor(); await amy.waitForTimeout(400); assert.equal(await amy.locator('.halves').count(), 0); await btn(amy, 'Close').click(); await amy.goto(base + 'longest'); await amy.getByText('Nothing measured yet').waitFor(); noDetail = false;

    step = 'second league, same account'; await boss.goto('http://127.0.0.1:4173/#/'); await btn(boss, 'Start a league').click(); await boss.getByLabel('League name').fill('Work League'); await btn(boss, 'Create league').click(); await btn(boss, 'Take Team 1').click(); await boss.getByText('Draft day is next').waitFor();
    await btn(boss, 'Work League').click(); await btn(boss, 'Test Dingers').waitFor(); await shot(boss, '16a-switch'); await btn(boss, 'Test Dingers').click(); await boss.getByRole('heading', { name: 'Test Dingers', exact: true }).waitFor(); await btn(boss, 'Test Dingers').click(); await btn(boss, 'Start or join a league').click(); await btn(boss, 'Join with a code').waitFor(); await boss.getByText('Test Dingers').waitFor(); await boss.getByText('Work League').waitFor(); await shot(boss, '16-home');

    step = 'full lineup league'; await btn(boss, 'Start a league').click(); await boss.getByLabel('League name').fill('Lineup League'); await btn(boss, 'Full lineup').click(); await boss.getByText('Draft a real lineup').waitFor(); await shot(boss, '30-new-lineup');
    for (let i = 0; i < 6; i++) await btn(boss, 'Fewer teams').click(); await btn(boss, 'Create league').click(); await btn(boss, 'Take Team 1').click(); await boss.getByText('Draft day is next').waitFor();
    { const L = boss.url().replace(/[^/]*$/, ''), spot = (p, n) => p.locator('.spots button').filter({ has: p.locator('b', { hasText: new RegExp(`^${n}$`) }) }), row = (p, n) => p.locator('.picker li.prow', { hasText: n });
      await boss.goto(L + 'people'); const code = (await boss.locator('.code').innerText()).trim(); await amy.goto('http://127.0.0.1:4173/#/join/' + code); await btn(amy, 'Join league').click(); await btn(amy, 'Take Team 2').click(); await amy.getByText('Draft day is next').waitFor();
      await boss.goto(L + 'commish'); await boss.getByText('10 rounds.').waitFor(); for (const [k, n] of [['1B', 0], ['2B', 0], ['3B', 0], ['OF', 1]]) await boss.getByLabel(k, { exact: true }).fill(String(n)); await boss.getByText('5 rounds.').waitFor(); await boss.getByText('5 rounds.').scrollIntoViewIfNeeded(); await shot(boss, '31-lineup-settings'); await btn(boss, 'Save settings').click(); await boss.getByText('Settings saved').waitFor();
      await amy.goto(L + 'draft'); await amy.locator('.spots').waitFor(); assert.equal(await row(amy, 'Kip Bruiser').count(), 1); assert.equal(await row(amy, 'Ned Crowder').count(), 0, 'no pitchers'); await spot(amy, 'C').click(); assert.deepEqual((await amy.locator('.picker li.prow b').allInnerTexts()).filter((x) => x !== 'Queue'), ['Cruz Moonshot', 'Gio Bomba', 'Hank Yardley'], 'only catchers');
      await btn(amy, 'Put Gio Bomba on deck').click(); await btn(amy, 'On deck (1)').waitFor(); await amy.waitForTimeout(500); await shot(amy, '32-lineup-prep');
      await boss.goto(L + 'draft'); await boss.getByText('5 rounds: C, SS, OF, DH, HBP').waitFor(); await btn(boss, 'Same order').click(); await btn(boss, 'Start the draft').click(); await btn(boss, 'Start').click(); await boss.getByText('You’re on the clock').waitFor(); await boss.getByText('5 spots to fill').waitFor();
      const draft = async (p, where, who, as) => { if (where) await spot(p, where).click(); await btn(p, `Draft ${who}`).click(); await p.getByRole('button', { name: `(${as})` }).click(); await p.locator('dialog').waitFor({ state: 'detached' }); };
      await draft(boss, null, 'Ace Hammer', 'SS'); await amy.goto(L + 'draft'); await amy.getByText('You’re on the clock').waitFor(); await amy.locator('.spots').waitFor();
      await draft(amy, null, 'Beau Longball', 'SS'); await boss.getByText('You’re on the clock').waitFor();
      assert(await spot(boss, 'SS').isDisabled(), 'shortstop is filled'); await draft(boss, 'C', 'Cruz Moonshot', 'C');
      step = 'lineup auto-pick follows the queue'; await amy.getByText('You’re on the clock').waitFor(); await btn(boss, 'Timer').click(); await boss.getByLabel('Time per pick').selectOption('30'); await boss.getByLabel('Auto-pick when time runs out').check(); await btn(boss, 'Save timer').click(); await boss.getByText('Round 3, pick 1').waitFor({ timeout: 45000 }); await btn(boss, 'Board').click(); await boss.locator('.picks-grid li', { hasText: 'Gio Bomba' }).getByText(/Caught looking/).waitFor(); await btn(boss, 'Players').click();
      await btn(boss, 'Timer').click(); await boss.getByLabel('Time per pick').selectOption('0'); await btn(boss, 'Save timer').click(); await boss.locator('dialog').waitFor({ state: 'detached' });
      await amy.locator('dialog').getByText('Gio Bomba').waitFor(); await btn(amy, 'Got it').click(); await amy.locator('dialog').waitFor({ state: 'detached' });
      // The live connection dies on both phones, the way an iPhone kills it in the background. Nobody should have to reopen the app.
      step = 'phones that stopped getting updates catch up'; assert(await amy.evaluate(() => goDeaf()) > 0); assert(await boss.evaluate(() => goDeaf()) > 0);
      step = 'lineup draft continues'; await shot(boss, '33-lineup-draft'); await draft(boss, 'All', 'Eli Fencer', 'DH'); assert.equal(await row(amy, 'Hank Yardley').count(), 1, 'a catcher still fits at DH'); await amy.getByText('You’re on the clock').waitFor(); await draft(amy, 'OF', 'Dex Upperdeck', 'OF');
      await boss.getByText('You’re on the clock').waitFor(); await btn(boss, 'Undo last pick').click(); await amy.getByText('You’re on the clock').waitFor(); await draft(amy, 'OF', 'Dex Upperdeck', 'OF'); await boss.getByText('You’re on the clock').waitFor();
      await draft(boss, null, 'Finn Tater', 'OF'); await amy.getByText('You’re on the clock').waitFor(); await draft(amy, 'DH', 'Ivan Plunk', 'DH'); await boss.getByText('You’re on the clock').waitFor();
      await draft(boss, 'HBP', 'Lou Bruise', 'HBP'); await amy.getByText('You’re on the clock').waitFor(); await draft(amy, 'HBP', 'Jose Peña', 'HBP'); await boss.getByText('Play ball!').waitFor();
      step = 'lineup on the field'; await boss.goto(L + 'team'); await boss.locator('.roster li').nth(4).waitFor(); assert.deepEqual(await boss.locator('.roster .rk').allInnerTexts(), ['C', 'SS', 'OF', 'DH', 'HBP']); const before = Number(await boss.locator('.score .tiles').innerText()); await shot(boss, '34-lineup-list'); await btn(boss, 'Field').click(); assert.equal(await boss.locator('.stand button').count(), 5); await shot(boss, '35-lineup-field');
      step = 'coming back to the app catches up'; await amy.goto(L + 'standings'); await amy.locator('.board li').first().waitFor(); await amy.waitForTimeout(800); assert(await amy.evaluate(() => goDeaf()) > 0);
      const show = (hidden) => amy.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
      await show(true); await btn(boss, 'Edit team').click(); await boss.getByLabel('Team name').fill('Woke Up'); await btn(boss, 'Save team').click(); await boss.locator('dialog').waitFor({ state: 'detached' });
      await amy.waitForTimeout(2200); assert.equal(await amy.locator('.board').getByText('Woke Up').count(), 0, 'the test really cut the connection'); await show(false); await amy.locator('.board').getByText('Woke Up').waitFor();
      await btn(boss, 'Edit team').click(); await boss.getByLabel('Team name').fill('Team 1'); await btn(boss, 'Save team').click(); await boss.locator('dialog').waitFor({ state: 'detached' });
      step = 'lineup move'; await boss.goto(L + 'commish'); await btn(boss, 'Make moves').click(); await boss.locator('select').first().selectOption({ label: 'Team 1' }); await boss.getByLabel('Dropping').selectOption({ label: 'Cruz Moonshot (C)' }); await boss.getByLabel('Takes effect').fill(iso(0)); await btn(boss, 'Add Hank Yardley').waitFor(); assert.equal(await btn(boss, 'Add Obi Slugger').count(), 0, 'a second baseman can’t catch'); await boss.getByLabel('Show every position').check(); await btn(boss, 'Add Obi Slugger').waitFor(); await boss.getByLabel('Show every position').uncheck(); await shot(boss, '36-lineup-move'); await btn(boss, 'Add Hank Yardley').click(); await btn(boss, 'Make the move').click(); await boss.getByText(/, C$/).first().waitFor();
      await boss.goto(L + 'team'); await boss.locator('.roster .dropped').waitFor(); await boss.waitForTimeout(500); assert.deepEqual(await boss.locator('.roster .rk').allInnerTexts(), ['C', 'C', 'SS', 'OF', 'DH', 'HBP']); assert(Number(await boss.locator('.score .tiles').innerText()) <= before + 1); await btn(boss, 'Field').click(); await boss.locator('.stand', { hasText: 'Yardley' }).waitFor(); await boss.goto(L + 'rules'); await boss.getByText('C, SS, OF, DH, HBP').waitFor();
      await boss.goto(L + 'commish'); assert(await btn(boss, 'Any position').isDisabled(), 'style is locked once there are players'); await boss.goto('http://127.0.0.1:4173/#/'); }
    step = 'twenty teams'; await btn(boss, 'Start a league').click(); await boss.getByLabel('League name').fill('Big League'); for (let i = 0; i < 12; i++) await btn(boss, 'More teams').click(); await btn(boss, 'Create league').click(); await btn(boss, 'Take Team 20').click(); await boss.getByText('Draft day is next').waitFor();
    step = 'delete league'; await boss.goto(boss.url().replace('overview', 'commish')); await btn(boss, 'Reset or delete').click(); await btn(boss, 'Delete this league').click(); await btn(boss, 'Delete league').click(); await boss.getByText('Your leagues').waitFor(); await boss.getByText('Big League').waitFor({ state: 'detached' });

    step = 'remove, rejoin block, hand over'; await boss.goto(base + 'commish'); await btn(boss, 'Reset or delete').click(); await boss.getByLabel('New commissioner').selectOption({ label: 'Amy' }); await btn(boss, 'Hand over').click(); await btn(boss, 'Hand it over').click(); await boss.getByText('Commissioner only').waitFor();
    await amy.goto(base + 'people'); await btn(amy, 'Remove').click(); await amy.locator('dialog').getByRole('button', { name: 'Remove' }).click(); await boss.getByText('You can’t open this league').waitFor(); await shot(boss, '24-lost'); await shot(boss, '17-removed');

    step = 'account deletion'; await amy.goto('http://127.0.0.1:4173/#/account'); await shot(amy, '21-account'); await btn(amy, 'Delete my account').click(); await shot(amy, '22-delete-account'); await amy.getByLabel('Enter your password to confirm').fill('secret12'); await btn(amy, 'Delete account').click(); await amy.getByText('You run "Test Dingers"', { exact: false }).waitFor();
    await boss.goto('http://127.0.0.1:4173/#/account'); await btn(boss, 'Sign out').click(); await boss.getByLabel('Email').waitFor(); await shot(boss, '23-signed-out'); await boss.getByLabel('Email').fill('casey@example.com'); await boss.getByLabel('Password').fill('secret12'); await boss.locator('form .btn.primary').click(); await boss.getByText('Work League').waitFor();
    console.log(untappable.join('\n')); console.log(checked, 'controls checked for tapping'); assert.deepEqual(untappable, []); assert.deepEqual(crashes, [], 'the app itself never errors');
    console.log('E2E PASSED');
  } catch (e) {
    console.log(`E2E FAILED at "${step}": ${e.message.slice(0, 900)}`); process.exitCode = 1;
    if (SHOTS) for (const [i, p] of pages.entries()) await p.screenshot({ path: `${SHOTS}/fail-${i}.png` });
  } finally {
    if (errs.length) console.log('Browser errors:\n' + [...new Set(errs)].join('\n'));
    await browser.close(); process.kill(-srv.pid);
  }
})();
