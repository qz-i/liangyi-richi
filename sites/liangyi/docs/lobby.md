# 两仪立直大厅

Add `./ui/lobby.css` to the document and import `mountLobby` and `openSettings` from `./ui/lobby.js`. The lobby and its sheets use `./art/moon.webp`, `./art/ink.webp`, `./art/title.webp` (fallback), `./art/crest.svg`, and `./art/player-0.webp` through `player-3.webp`.

```js
const lobby = mountLobby(host, {
  onStart({ mode, length, tieBreak, names, humans }) {},
  onOnline() {},
  onRules() {},
  onResume() {},
  onSettings(patch) {},
  onProfile({ name, avatar }) {},
  playSound(key) {},
});

lobby.update({ profile, settings, resume, history });
lobby.settings();
lobby.destroy();
```

- `profile` is `{name, avatar}`. Names support up to 12 characters. `avatar` is 0–3.
- `settings` is `{speed, hints, twoClick, reducedMotion, muted}`. Speeds are `slow`, `normal`, and `fast`. Settings callbacks receive only the changed fields.
- `resume` is `null` or `{mode, length, label}`. Starting a new local match requires confirmation while a saved match exists.
- `history` is an array of `{date, mode, length, rank, score, points}`. The lobby displays the array in supplied order. Dates can be ISO strings or `Date` values. `rank` starts at 1. `score` is the raw table points total and `points` is the final tournament matchScore.
- Start modes are `solo` and `local`. Match lengths are `single`, `east`, and `south`. `names` always has four entries, including bot names. `humans` is 1 for single-player and 2–4 for same-screen play. Single-hand matches submit `tieBreak: false`.
- `update` accepts any subset of the top-level data; profile and settings patches are merged. The returned `destroy()` removes the lobby, including any active dialog and event handlers.
- `openSettings(host, settings, onSettings, onClose)` opens the same settings sheet independently. It returns `{update(settings), close()}`. The host must be connected to the document. Updates can be partial, and `onClose` fires after the dialog is removed. The sheet keeps a local settings draft synced as controls change and calls `onSettings(patch)` immediately.
- The lobby uses `playSound('click')` for an action. Audio itself comes from the controller.
