# Engine interface

`dist/core/game.js` exports `newGame({names, seed, length, dealer, tieBreak}={})`, `actions(state, seat)`, `act(state, seat, action)`, and `viewFor(state, seat)`. Four names are optional. A number or string seed is optional. Length is `single`, `east` (default), or `south`. Dealer defaults to seat 0, and seats increase modulo four. Seat wind kinds increase clockwise from the dealer. Set `tieBreak` to true for a match that must finish with a unique first place. Both state and views are plain JSON. The service keeps state private, sends each viewer a personalized view, and calls `act` only with the authenticated player's seat.

`actions` returns action objects as either `{type}`, `{type,tile}`, or `{type,tiles}`. Tile IDs are physical integers 0–135, and `Math.floor(id/4)` is the tile kind. Send an offered action back unchanged. `act` validates and mutates state in place, returns that state, and throws for invalid choices. Passes/calls/ron during a claim window are committed simultaneously. Calls contain only the tiles contributed from the acting player's hand. `ankan` uses `tiles` and `kakan` uses `tile`. A `riichi` action also selects the discard using `tile`. The seat may be 0–3. Pass `null` to `viewFor` for an observer view.

## Personalized view

| Field | Contents |
| --- | --- |
| `seat` | Viewer seat, or null. |
| `length` | `single`, `east`, or `south`. |
| `tieBreak` | Whether a tie for first extends an East or South match. |
| `stage` | `turn`, `claim`, `draw` (exhaustive draw choices), `result`, or `end`. |
| `players` | Four entries, each with `name`, `points`, `hand`, `handCount`, `draw`, `melds`, `discards`, and `riichi`. |
| `dealer`, `turn` | Seat indices. During a claim, `turn` identifies the tile's owner. |
| `roundWind`, `handNumber` | Wind tile kind 27–30, and number 1–4 within the round. |
| `honba`, `kyotaku`, `remaining` | Continuation counters, count of 1,000-point deposits, and count of live tiles. |
| `doraIndicators` | Public indicator tile IDs. |
| `lastDiscard` | `{seat,tile,tsumogiri,riichi,calledBy}` or null. A discard remains in its river entry when called, and `calledBy` is null or the caller seat. |
| `claim` | `{type:'discard'\|'kakan',seat,tile}` or null. |
| `event` | The most recent public event, with monotonic `serial`, type `start`, `draw`, `discard`, `meld`, `kakan`, `exhaustive`, `result`, or `end`, and relevant public `seat`, `tile`, or `meld`. Opponents' draw IDs are omitted. |
| `actions` | Legal actions for the viewer, empty for an observer or player who already submitted. |
| `pendingSeats` | Public seats able to act on a turn or result. During claims and exhaustive draws, this only includes the viewer when they have a pending choice. |
| `furiten` | The viewer's own status, `riichi`, `temporary`, `permanent`, or null, in that precedence. Observers receive null. |
| `result` | Null, or result described below. |
| `standings` | Null during a match, or final entries ordered by rank as described below. |

A player's `hand` includes the current `draw` tile. The field is an array of tile IDs for that player and null for everyone else unless the result reveals their hand. The `draw` is the drawn tile ID or null. An unknown draw is always null. Melds use `{type,tiles,from,called}` where `from` and `called` are null for `ankan`. Discard entries use `{tile,tsumogiri,riichi,calledBy}`. `riichi` is a boolean. Turn action types are `discard`, `riichi`, `tsumo`, `ankan`, `kakan`, and `kyuushu`. Claim action types are `ron`, `chi`, `pon`, `minkan`, and `pass`. Exhaustive draw action types are `tenpai` and `noten`. During `result`, any of the four seats may use `next` to proceed.

Results always contain `{type, deltas, points, winners, tenpai, revealed, uraIndicators}`. Type is `ron`, `tsumo`, `exhaustive`, or `kyuushu`. `deltas` and `points` contain four entries in seat order. Deltas include deposits paid and points transferred during the hand. `winners` is a list of `{seat, from, tile, hand, melds, score, liability}` with `from` null for tsumo. `liability` is null or `{seat,yaku,yakuman}`. `score` is the result of `scoreHand`. `tenpai` lists the seats that opened their hands in an exhaustive draw. `revealed` has four entries, an array of tile IDs or null for each seat. Standings entries are `{seat,name,rank,points,matchScore}`. The score is stated in thousands of points after return, oka, and uma. `next` after the final result opens stage `end`.

The state fields include all public data before masking plus internal walls, pending decisions, and turn flags. Its structure is private to engine and engine tests. A server can persist and resume an in-progress match with `JSON.stringify` and `JSON.parse`. `event.serial` advances on public game events, and the game is independent of call timing. A caller who needs a network mutation version should keep one separate from this visual event serial.

## Rules used by the state machine

- The live wall is shuffled by Fisher–Yates. A kan shifts a tile from the live wall into the 14-tile dead wall and takes one of four replacement draws. There is one dora indicator and one ura indicator throughout the hand. The ura indicator is revealed only after a riichi winner.
- A riichi discard can be made on the final turn and can take the player's score below zero. The declaration and deposit take effect when the discard survives all ron claims. A post-riichi concealed kan must use the just-drawn fourth copy, preserve all the distinct waits, and leave the cleared kind as a triplet in every compatible pre-kan winning shape. Only an added kan exposes a robbable tile. A completed call or kan, or the declarer's next discard, ends ippatsu.
- A tile of a structural wait that passes creates temporary furiten until the player's next draw, including a replacement draw. After committing riichi, missing a wait creates furiten for the rest of the hand. The viewer can see their own missed wait as soon as they decline it during a claim. The player's river is checked against current waits, separating the drawn tile on a draw turn and waiting for a discard to establish the shape after chi or pon. All kinds of furiten allow tsumo.
- The closest ron winner in turn order receives the whole riichi deposit stack. Every winner is paid their own honba. For 大三元 or 大四喜, calling the last required visible honor triplet or quad assigns liability to that discard's owner. In a tsumo, the liable player pays the full yakuman component. In a ron, the liable player and the discarder split that component equally, or the discarder pays all of it when they are also liable. Honba and unrelated yakuman use the usual payments.
- The dealer repeats on a win, a declared tenpai draw, or 九种九牌. On an exhaustive draw, riichi reveals automatically. Other structurally tenpai players may choose whether to reveal, using owned tiles to rule out a fifth copy. Riichi deposits carry into the next hand after a draw. Single mode scores one hand before showing standings even when the dealer qualifies to repeat.
- East and South matches finish after the normal dealer rotation of their final scheduled wind. With `tieBreak` enabled, a tie for first at that point plays another full round. Each extension uses the next wind in the East, South, West, North cycle. The result is checked again after the complete rotation of each added round. Any remaining deposits and the 20-point oka are shared equally among tied first-place players. Tied players average the uma values of their occupied ranks.
