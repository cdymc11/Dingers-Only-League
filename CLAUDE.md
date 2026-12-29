# Dingers Only (multi-league app)

See README.md for the layout and commands.

## Rules
- Never touch the `dingersonly2026` repo or its Firebase project. That is the owner's live 2026 site.
- Pushing to `main` deploys to the public site. Work on a branch and get the owner's OK first.
- `firestore.rules` is not deployed by CI. If it changes, tell the owner to publish it in the Firebase console.
- Run all three test commands before saying something is done.

## Design decisions
- Scores are always computed from dated events (`stats.events[id] = [[day, hr, hbp]]`). Never store running totals or
  baselines: that caused the old app's dropped-player bugs. A player counts from `addedOn` (inclusive) to `droppedOn` (exclusive).
- A player can score for several teams in a season, never for two on the same day. Every way onto a roster (move, undo, add) goes through
  `mustNotOverlap` in `src/db.js`. Keep it that way for any new one.
- An active player's document id is `p<mlbId>`, so nobody can be on two teams. Dropped players are `x<mlbId>_<moveId>`.
- Draft picks are transactions checked by the rules: right turn, right team, open slot.
- Two roster styles. **Any position** (`settings.lineup` is null) is the original. **Full lineup** has `settings.lineup`, a count per
  position (`src/lib/lineup.js`). There each HR spot saves a `slot` (C, 1B, 2B, 3B, SS, OF, DH) that never changes, even if MLB
  lists the player elsewhere later. `type` (hr or hbp) still decides scoring. `hrSlots` is kept equal to the lineup's total, so
  round counts work for both. Draft counts are keyed by slot. The style can't change once rosters have players.
- The rules check a pick's slot and limit but can't check a player's real position, because MLB data isn't in the database.
  Commissioners can tick "Show every position" to override it in Moves and Teams.
- People join through `invites/{code}`. Emails are never stored in Firestore.
- An empty day from the MLB feed never erases points (`applyDay`).
- Projection constants (1.6 multiplier, 0.9 cap) come from the original site. Don't change them unless asked.
- No MLB logos or player photos, because this is headed for the App Store.
- Draft clock: `draft/state` has `pickSeconds`, `autoPick` and `turnStartedAt` (server time). There is no server: when time
  runs out, a phone that has the app open makes the pick (owner's first, then commissioner's, then anyone's) and the rules
  check it, including that it takes the top free player in that team's queue.
- `queues/{teamId}` is private until that team's time is up. Read other teams' queues with `getQueue` (a transaction),
  never a plain `getDoc`: on a long-open page the rules see an old `request.time`.
- Phones that sleep can lose the live connection silently: the screen freezes while transactions still work. `reconnect()` in
  `src/db.js` runs when the app comes back, and `keepDraftLive` compares the draft with the server (every 5 seconds in the draft
  room). `tests/deaf.js` copies the failure. Keep both.
- Projections (`src/lib/projections.js`) use three seasons of MLB and minor-league stats, backtested on 2026. A third number
  means "if he plays regularly". Bump `PROJ_VERSION` when changing them.
- The Google button only shows if Google is enabled in Firebase Authentication.
- Notifications run free on GitHub (`notify.yml`, `notifier/`), because the owner chose not to use a paid Firebase plan. So there
  are no instant alerts such as "you're on the clock". Action logs are public: never print names, ids or endpoints there.
- `public/sw.js` handles notifications only. Never add page caching to it: stale copies stranded users before.
- "Not loaded yet" is not "empty". Never let someone edit saved data (like a queue) before the server's copy has arrived.
- On iPhones the clock and home bar cover the app. `.top` leaves room above and `.page`/`.gate` below; every full screen needs both. The
  walkthrough's `shot()` also checks that every control on that screen can be tapped, so call it for each new screen.
- Look: vintage cream headers, white cards, navy for things you tap, red for "now" (selected tab, clock, +1), pink for losing
  places, black names. Colors are variables at the top of `src/styles.css`. Every league screen is a `<Shell>` with a `<Top>`.
- Team logos live in `src/lib/logos.js`. A team saves the logo's key in `emblem` (old teams have an emoji, mapped in `OLD`). Every
  logo includes something from baseball, and two teams in a league can't pick the same one. Never rename or remove a key.
- The owner decided against a Compare tab.
- Distances and splits live in `<season>-detail.json`, apart from the scores, and load only on screens that show them (`useDetail`). The
  app must work without that file. Scores never read it.
- The owner decided against draft steals and busts.
- Before touching layout, read "Design system" in README.md. Use its spacing, outline and corner tokens; `tests/design.test.mjs` checks.
  Typography and icon changes need the owner's OK first.
