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
- `src/lib/insights.js` works out pace, streaks, splits, draft steals and busts, and longest home runs.
- `notifier/` sends home run and HBP alerts from GitHub (`notify.yml`). The service account in the `FIREBASE_SERVICE_ACCOUNT`
  secret needs the "Cloud Datastore User" role.
- Donation link: set `DONATE_URL` in `src/config.js`.

## Commands

    npm install
    npm run dev          # local app, real database
    npm test             # scoring and stats
    npm run test:rules   # database rules (needs Java)
    npm run test:e2e     # full two-person walkthrough (needs Java and Playwright)
