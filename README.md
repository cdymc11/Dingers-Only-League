# Dingers Only

Fantasy baseball for groups of friends. Home runs and hit-by-pitches, nothing else.
Anyone can make an account, start a league, invite friends, draft, and follow the season on a phone.

## Going live (once)

1. Firebase console > project `dingers-only-league` > Firestore Database > Rules: replace everything with `firestore.rules`, then Publish.
2. Authentication > Sign-in method: Email/Password is on.
3. Merge to `main`. GitHub builds the app and deploys it to Firebase Hosting.

Leagues made with the old version won't open in this one.

## How it fits together

- `src/` is the app (Preact, built with Vite). `src/db.js` holds every read and write.
- `firestore.rules` decides who can do what. The app can't get around it.
- `src/lib/scoring.js` works out every score. No totals are saved anywhere.
- `scripts/update-stats.mjs` runs four times a day on GitHub (`stats.yml`) and saves `<season>.json` to the `data` branch.
  While someone has the app open, it adds today's games live. It also saves `<season>-detail.json`: distances and splits for player cards.
- `src/lib/lineup.js` holds the position rules for Full lineup leagues, and `src/field.jsx` draws a team on the diamond.
- `src/lib/insights.js` works out pace, streaks, splits and longest home runs.
- `notifier/` sends home run and HBP alerts from GitHub (`notify.yml`). The service account in the `FIREBASE_SERVICE_ACCOUNT`
  secret needs the "Cloud Datastore User" role.
- Donation link: set `DONATE_URL` in `src/config.js`.

## Design system

Everything lives at the top of `src/styles.css`, and `tests/design.test.mjs` fails if something strays from it.

- **Spacing:** 4, 8, 12, 16, 24, 32 (`--s1` to `--s6`). Nothing in between.
- **Two left edges:** the page (`--gutter`, 16) and the inside of a card (`--pad`, 12 more). Titles, cards, buttons and loose text share the first.
- **Text:** 40, 32, 26, 20, 16, 14, 13 (`--t1` to `--t7`). Yellowtail script for the title in the cream band and the Caught looking sign, nowhere else, Roboto Condensed for headings and scores, Libre Franklin for the rest.
  Names with three capitals in a row, or letters outside the Latin alphabet, stay in Roboto Condensed (`lettering` in `src/ui.jsx`).
- **Icons:** one set, `ICONS` in `src/ui.jsx`. Never type a symbol. Every row that opens something ends in the `go` arrow.
- **Outlines:** `--edge` means you can tap it or type in it. `--line` only separates. Corners are `--r`, round buttons are `--r-pill`.
- **Shape says what a control does:** tabs with the red swoosh change the page, the slider switches what's on it, round buttons do something.
  One navy button per screen: the main thing to do there.
- **The red swoosh** (`.swoosh`) is the stroke from the logo. It marks the tab you're on, your turn to draft, and first place. Nothing else.
- **The backwards K** (`Kay`) means something bad: time ran out on a pick, or a losing place. Words always say which.
- **Baseball words** are for labels and messages (On deck, Rain delay). Buttons that do something important stay plain.
- **Red** means now, or a permanent delete. Buttons repeated down a list stay plain, and the confirmation is red.
- **Sizes:** at least 44 high for anything you tap, 56 for a list row. Rows and column headings use the same gaps, so they line up.
- **Menus:** five bottom buttons, each with one job: Home (the standings), Scores, My team, Players, League (everything you look up now and then).
  Draft takes the Scores spot until the draft is done. Your own notifications and account are top right, never mixed in with the league.
- **Details** under a name are separated by commas. A menu item and the page it opens have the same name.

- **Ballpark:** `src/ballpark.jsx` ends every page except the draft room and commissioner pages, where people are busy.
  Its greens and clay are only for the drawing.

## Commands

    npm install
    npm run dev          # local app, real database
    npm test             # scoring and stats
    npm run test:rules   # database rules (needs Java)
    npm run test:e2e     # full two-person walkthrough (needs Java and Playwright)
