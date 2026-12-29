# Portable offline export

Run the exporter with Node from the project root:

```sh
node tools/offline.mjs dist/index.html /path/to/liangyi.html
```

It bundles the page's native module script into a browser IIFE, bundles and inlines local stylesheets (including their CSS URL assets), and embeds local `art/` and `audio/` files as typed data URLs. The resulting HTML can be opened directly with `file://`; it has no external runtime requests. Runtime-created asset URLs can use `globalThis.__LY_ASSET__('art/name.webp')`, backed by `globalThis.__LY_FILES__` with the original relative path as the key. When the map has no entry, the helper returns the relative path for an ordinary served build.

The generated original sound clips are in `dist/audio/`. UI code can import `createSound` from `dist/ui/sound.js`:

```js
import { createSound } from './ui/sound.js';
const sound = createSound(); // registers a first-gesture unlock; it plays no music
sound.play('tile');
sound.play('draw');
sound.play('select');
sound.play('call');
sound.play('pass');
sound.play('click');
sound.mute(true); // immediate master gain to zero
sound.mute(false);
sound.destroy();
```

Supported keys are `tile`, `draw`, `select`, `win`, `riichi`, `deal`, `call`, `pass`, and `click`. `tile` cycles among three short variants. Audio decode starts on the first pointer or keyboard gesture, and playback uses a small cached Web Audio buffer set.
