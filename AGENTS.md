# AGENTS.md

Dialogia is a local-first, bring-your-own-key (BYOK) chat and tutoring single-page app. Vite,
React 18, TypeScript, Zustand, Tailwind v4, Dexie/IndexedDB, Bun, Cloudflare. No server, no router:
one page.

[ARCHITECTURE.md](ARCHITECTURE.md) says how it fits together and why; read it before structural
work. [CONTRIBUTING.md](CONTRIBUTING.md) has commands, conventions and testing. This file lists only
what looks safe and is not.

## Before you declare done

- `scripts/ci.sh` passes: hygiene, types, the whole test suite, Prettier, ESLint and the dead-code
  gate, side by side in about 20 seconds.
- `bun run e2e` passes if a person could see the change: Chrome's engine and Safari's.
- `bun run upgrade` passes if you touched what is stored, the service worker, or how the app starts.
- `bun run build && bun run budget` passes if you added an import. `bun run bench` if you touched
  something that runs while a reply arrives, a chat opens, or the app starts.

## Speed: what must stay true

A reply changes the store about twenty times a second. Anything done "on every update" is done then.

- **A change copies only the chat it touches.** Messages live in `messagesByChatId`, one immutable
  list per chat. Go through `src/lib/messages/transcripts.ts`; never build an index across chats.
- **A finished message does not re-render while another is written.** `MessageCard` is memoized on
  its message and a few booleans. What they share comes from `useTranscript()`, whose actions never
  change identity. A callback or object made in `MessageList` and passed to every card undoes this.
- **Nothing measures the page per flush.** Reading `scrollHeight`, `offsetTop` or
  `getComputedStyle` in an effect that runs as words arrive lays out the whole reply again. Measure
  in a `ResizeObserver`, or when a turn starts.
- **The stream batches flushes** (32 ms, on a frame: `streaming/accumulator.ts`) and **checkpoints**
  the partial reply to IndexedDB. Keep both. `StreamingMarkdown` re-parses only the last block.
- **Startup stays small.** Statically importing a dialog, zod, the tutor's engine or a chat
  transport from anything `src/main.tsx` reaches puts it in every first visit.

## Data: what must survive

- **Persisted names are a compatibility surface**: `localStorage['dialogia-ui']`, IndexedDB
  `dialogia` and `dialogia-keys`. No renames without a migration. `tests/persistedStoreCompat.test.ts`
  guards the key set. A `PersistFragment` reads only the store keys it returns.
- **Only `src/lib/db/repository.ts` touches the tables.** Its wrapper announces each write to other
  tabs, so a write around it is invisible to them. Code that takes in another tab's write never saves
  it again, or two tabs echo each other.
- **Only the open chat's messages are sure to be in memory.** The latest dozen chats are read ahead;
  the rest load when opened. Anything about all of them asks the repository.

## Security

- **Never add `rehype-raw`** or put a model's words in `innerHTML`. Output is untrusted and keys live
  in the same origin. Prism's escaped HTML (`components/markdown/prism.ts`) is the one exception.
- **The production build runs under a Content Security Policy** (`src/lib/csp.ts`): scripts, images
  and workers from this origin only. A remote image renders as a link, because its URL can carry the
  conversation out. A CDN script, web font or remote image will be blocked.
- **`web_fetch` reads only an address that came from search or from the person** (`fetchAllowed`), and
  memory refuses writes in a reply that has read the web. An attachment's `dataURL` is its own bytes.
- **Never emit an ungated field for a person's own server.** A strict one rejects the whole request
  over one unknown key, so an unlisted capability is never sent.

## Structure

- **Layers are lint-enforced**, dynamic and relative imports included (`eslint.config.js`). A helper
  both sides need belongs in a layer both may import. There are no import cycles; keep it so.
- **`src/lib/modules.ts` is the only door to `src/modules/*`.** `AppModule.load` stays a dynamic
  import and panels stay `lazyComponent`: static, they load the module for everyone and close a cycle
  through the store.
- **A module that acts when imported is listed in `package.json`'s `sideEffects`**, or the bundler may
  drop it. `tests/sideEffects.test.ts` checks.
- **`m.div`, never `motion.div`.** The animation engine loads after the first screen, and
  `LazyMotion strict` throws on the full component.
- **Colours come from `styles/tokens.css`** via `color-mix`, never a hex literal.

## Easy to mistake

- A text field that acts on Enter or Escape asks `isComposing` (`lib/ui/composing.ts`) first: with a
  Japanese or Chinese input method those keys confirm or cancel a word, not the field.
- A store patch with nothing to change is `{}`, never the state itself: patches get spread beside
  others, and a stale state spread last undoes them.
- Endpoint _config_ lives in the store; the request path reads `transport/endpointRegistry.ts`, which
  the slice republishes into. Keys are read synchronously from a cache warmed by `loadKeys()`.
- "Provider-native search" (a request field) and a `SearchProvider` (a tool call) are different
  mechanisms. `SearchMode` is an open string.
- `bun run test` ignores a path you pass it and always runs everything, on `fake-indexeddb`: tests use
  the real schema and queries. Wait for a condition (`tests/helpers/until.ts`), not a fixed time.
