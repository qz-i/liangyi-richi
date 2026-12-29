# Playing table

Load the stylesheets in the order used in `dist/index.html`, including `desk.css`, `fit.css`, `verdant.css`, `controls-glass.css` and `settlement.css`. Import `mountBoard` from `dist/ui/board.js` and call `mountBoard(host, callbacks)` with a host sized for the available screen. Call `update(view, settings)` with the current personalized engine view on each state change. `destroy()` removes the table and its listeners.

- `onAction(action)` receives the original offered action. A command returning false, rejecting its promise, or timing out allows input again. Send a fresh view after an accepted action.
- `onMenu()`, `onRules()`, `onSound()` open the shell controls. `onExit()` is optional and defaults to `onMenu()`.
- `playSound(name)` is optional. The table uses `deal`, `draw`, `tile`, `select`, `pass`, `riichi`, `call` and `win`.
- Settings include `twoClick`, `hints`, `muted`, `reducedMotion`, and an optional four-element `avatars` array indexed by absolute seat. The table uses the local `art/verdant.webp`, rendered from `tools/verdant.frag`. The optional WebGL pass in `refraction.js` distorts only this background and stops while the game is paused. System reduced-motion settings also apply.

Mouse click discards a legal tile and honors the two-click preference. Touch taps lift a tile and a second tap discards it. A vertical drag starting on a legal tile discards it when released 33 px or more above the starting point. A sideways finger sweep previews the tiles and selects on release. Click the center dial for score differences and the active dora. Right-click passes an available claim or discards the drawn tile. Left and right arrows focus a hand tile. Enter and Space activate the focused tile or action. Esc closes a choice or passes the claim. D uses the right-click shortcut. A shell modal should move focus outside the board or make its ancestor inert while open.

Keep passing the same mounted board updated views to preserve hand positions and animate discards. The table captures the source before replacing any changed public areas and compares the latest public discard even when the engine's last event is the next draw. An asynchronously delivered view can skip intervening AI events. Emit each public view when connected animations are desired. The tile faces, backs, and print rules can also be used independently of the table.
