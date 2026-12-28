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
- An active player's document id is `p<mlbId>`, so nobody can be on two teams. Dropped players are `x<mlbId>_<moveId>`.
- Draft picks are transactions checked by the rules: right turn, right team, open slot.
- People join through `invites/{code}`. Emails are never stored in Firestore.
- An empty day from the MLB feed never erases points (`applyDay`).
- Projection constants (1.6 multiplier, 0.9 cap) come from the original site. Don't change them unless asked.
- No MLB logos or player photos, because this is headed for the App Store.
