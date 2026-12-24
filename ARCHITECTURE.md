# Architecture

Dialogia is a static single-page app (SPA). There is no server. The browser holds the chat
history, the provider keys, and every decision about where a request goes, and every model call
goes from the page to the provider the user holds a key for.

This document describes how the client is put together and which boundaries are load-bearing. For
setup and deployment see [README.md](README.md). For how to work in the repo see
[CONTRIBUTING.md](CONTRIBUTING.md).

## The shape of it

```
index.html ──▶ src/main.tsx ──▶ App ──▶ DesktopShell / MobileShell + AppOverlays
                                       │
                                       ▼
     ┌─────────────────────────────────────────────────────────────┐
     │  src/components/**     React tree; reads the store only     │
     ├─────────────────────────────────────────────────────────────┤
     │  src/lib/store/**      Zustand slices + persistence         │
     ├─────────────────────────────────────────────────────────────┤
     │  src/lib/services/**   Turn lifecycle, bootstrap, titles    │
     ├─────────────────────────────────────────────────────────────┤
     │  src/lib/agent/**      Compose, plan, stream, tools         │
     ├─────────────────────────────────────────────────────────────┤
     │  src/lib/transport/**  Endpoints, auth, provider clients    │
     └─────────────────────────────────────────────────────────────┘
                    │                              │
                    ▼                              ▼
        src/lib/db/**  (IndexedDB)      provider API
        src/lib/keys/** (IndexedDB)
```

There is one page and no router. `src/main.tsx` sends any other address home, and `CrashBoundary`
shows a page of its own if the app fails to draw.

One thing sits beside that stack rather than inside it. `src/modules/` holds removable feature
modules. Today there is one, `tutor`. Core reaches a module only through `src/lib/modules.ts`.

## Enforced boundaries

ESLint's `no-restricted-imports` and `no-restricted-syntax` rules in `eslint.config.js` are the real
specification, and this list is the summary. A violation fails `bun run lint` even when types pass.

| Layer                                           | Must not import                                       |
| ----------------------------------------------- | ----------------------------------------------------- |
| `src/lib/db/**`                                 | agent, store, components                              |
| `src/lib/agent/**`                              | UI components, `src/lib/services/**`                  |
| `src/lib/transport/**` and the provider clients | `src/lib/agent/**`                                    |
| `src/components/**`                             | transport clients, `rehype-raw`                       |
| everything outside `src/lib/modules.ts`         | `@/modules/*`, statically, dynamically, or relatively |

Two consequences are worth knowing in advance.

- A helper both the agent and the services need belongs in a layer both may import. User-facing
  notice text lives in `src/lib/store/notices.ts` for exactly this reason. The same rule keeps the
  import graph free of cycles.
- The `rehype-raw` ban is a security control. Model output is untrusted and a user's own provider
  keys live in the same origin, so the markdown pipeline must never render raw HTML.

## State

The store is one Zustand store composed from slices in `src/lib/store/createStore.ts`.

```ts
buildStoreInitializer(modules = ENABLED_MODULES): StoreInitializer;
```

`src/lib/store/index.ts` wraps it in `persist`, connects it to the other tabs (see below) and
does nothing else. Every consumer that needs a store builds from `buildStoreInitializer()`, and
that includes the app, the tests and the headless tutor runner. Adding a field or an action means
editing exactly one slice file. There are no mirrors.

The core slices are `chatSlice`, `messageSlice`, `modelSlice`, `memorySlice`, `uiSlice` and
`endpointSlice`. Modules contribute their own through `AppModule.storeSlice`, and augment
`ModuleStoreActions` by declaration merging so their actions are typed on the composed store.

### Messages: one list per chat

`messagesByChatId` holds each chat's messages as one immutable list in reading order, and
`src/lib/messages/transcripts.ts` is the only code that knows it. Changing a message copies that
chat's list and nothing else, so writing a reply costs the same with ten saved messages or a hundred
thousand. (An earlier shape, every message in one map by id, was copied on each flush and took half
of a reply's main-thread time for someone with a long history.) Its functions return patches for
`set`; one that changes nothing is `{}`, so patches can be spread together in any order.

**Only the open chat's messages are sure to be in memory.** Startup reads that chat alone, then the
latest dozen while the browser is idle. Any other loads when opened (`ensureChatMessagesLoaded`),
which takes a few milliseconds. `loadedMessageChatIds` and `nonEmptyChatIds` track what is in memory
and are ephemeral. Work over every message (export, import, usage, quick search) goes to the
repository, which reads the table in short pages, so a scan never holds up a reply being saved.

### A reply's versions

Try again keeps the old reply. `src/lib/messages/versions.ts` owns the shape: the shown version is
the message's own fields, and the others wait in `Message.versions` with `versionIndex` saying where
the shown one sits (absent means last). Everything that reads a message (the transcript, the next
request, export, other tabs) therefore sees the shown version with no change of its own, and a
branch copies it alone. Each version carries its own model, reasoning, annotations, usage, metrics
and tool rounds; the row keeps its id and `createdAt`, so its place in the transcript never moves.

Versions switch and are deleted only in the latest exchange, because a later turn was written
under the version shown then. Deleting removes the shown version and shows the one before it; the
last one left is the reply. An edit's rerun replaces the reply and its versions (they answered
other words), and so does Try again where a module's record follows the transcript
(`latestExchangeOnly`), because that record has already let go of the old reply.

### What gets persisted, and where

There are three separate stores, deliberately.

| Data                                              | Where                         | Versioned by              |
| ------------------------------------------------- | ----------------------------- | ------------------------- |
| Chats, messages, folders, KV records              | IndexedDB `dialogia` (Dexie)  | `DB_SCHEMA_VERSION`       |
| Tutor event logs (`tutorEvents`)                  | IndexedDB `dialogia` (Dexie)  | `DB_SCHEMA_VERSION`       |
| Long-term memory (`memoryFolders`, `memoryNotes`) | IndexedDB `dialogia` (Dexie)  | `DB_SCHEMA_VERSION`       |
| UI preferences, endpoint configs                  | `localStorage['dialogia-ui']` | `STORE_MIGRATION_VERSION` |
| Provider and search API keys                      | IndexedDB `dialogia-keys`     | its own Dexie version     |

Keys live in a database of their own so that `exportAll`/`importAll`, which walk the `dialogia`
database, cannot reach them even by accident. "Keys are never exported" is structural rather than a
rule someone has to remember.

Persisted UI state is composed rather than enumerated. Each slice exports a
`PersistFragment` with `partialize` and an optional `merge`, and `src/lib/store/persistence.ts`
folds them together. A fragment's `merge` sees the untouched current state, because the blind key
spread above it has already replaced its key with the persisted partial. Migrations stay central in
`src/lib/store/migrations.ts`, since they operate on raw JSON that may name removed fields.

The store asks to be saved on every update. `createPersistedStateReader` gives back the same object
until a persisted key changes (a fragment reads only the keys it returns, so those keys decide), and
`preferenceStorage.ts` writes only when the text differs from what is saved. A reply arriving
therefore writes no preferences and wakes no other tab.

**Persisted key names are a compatibility surface.** `tests/persistedStoreCompat.test.ts` round-trips
a pre-refactor blob through migrate → merge → partialize and asserts the exact key set.

### Tabs keep each other in step

Every tab has its own store over the one `dialogia` database. Preferences follow through the
`storage` event on `localStorage['dialogia-ui']` (`src/lib/store/index.ts`). Everything in IndexedDB
follows through a `BroadcastChannel` (`src/lib/sync/tabChannel.ts`, a no-op where there is none).

- **The repository announces.** `src/lib/db/announce.ts` wraps it, so each write is announced once
  it has landed: chat and folder rows by id, message rows by chat and id, deletions, a chat's tutor
  log, a backup import. Announcements carry ids, never content. A write that bypasses the
  repository is invisible to the other tabs.
- **The receiver reads back.** `src/lib/store/tabSync.ts` takes the rows from IndexedDB into the
  store. Messages go only into a chat whose messages are loaded; an unloaded chat just becomes
  non-empty, and lazy hydration loads it later. A deleted chat goes the way a local delete goes. A
  module re-reads its log through `onEventsChangedElsewhere`.
- **Memory says only that it changed.** Every memory write announces `memory`, and the receiver
  reads all of memory again (`refreshMemory`), which is small, and writes nothing back. The last
  consolidation is saved in the same write as the rows it changed, so it arrives with them.
- **Keys say only that they changed.** `src/lib/keys/store.ts` announces `keys` after saving or
  removing one, naming neither the key nor its provider. The receiver reads its key cache again
  from `dialogia-keys` and reloads the models, as saving a key in the same tab does.
- **No echo.** What a tab adopts is set into the store and never written back, so nothing it hears
  is announced again. The only writes a received announcement can cause are this tab's own: the
  tutor's unsaved events, or the last checkpoint of a reply stopped because another tab deleted its
  chat.
- **Never under this tab's own reply.** Messages another tab saves in a chat where this tab is
  streaming wait until its turn ends. Otherwise the in-flight message could be replaced by an
  older copy from disk.
- **Replies in progress are announced too.** A tab says when it starts and stops writing a reply,
  with the reply ids. It repeats this every 15 s while the reply lasts, answers a newly opened
  tab, and says it has stopped on `pagehide`. The other tabs list those replies in
  `repliesInOtherTabs`. They render them as streaming, not with the "page closed" cut-off note
  their checkpoints carry on disk, and they refuse to start a turn in that chat, asking once when
  the turn is asked for and again just before it claims the chat. A turn started there would miss
  the reply, and the transcript would interleave two turns. A writing tab not heard from for 60 s
  is let go.

### Chats from ChatGPT and Claude

Settings › Data also takes the `conversations.json` of a ChatGPT or Claude data export, or the
export's `.zip` (read with `Blob.slice` and `DecompressionStream`, so only the directory and that
one entry are touched). `src/lib/historyImport/` tells the two apart by shape, follows ChatGPT's
`mapping` tree from `current_node` to the root (and Claude's `parent_message_uuid` chain, where
messages carry one), and keeps only the person's and the assistant's words: tool calls, tool
output, thinking and hidden system turns are dropped, and pictures and files become a bracketed
note. Each conversation becomes a chat with ids derived from the source's (`chatgpt-<id>`,
`claude-<uuid>`), in a folder per source, written through `importAll` in batches with a yield
between them. A second import therefore doubles nothing; a chat brought in before keeps its own
row (title, folder, settings) and takes the export's messages again by id. Nothing is added to
the schema.

## A turn, end to end

1. The composer first asks `canSendWithModel` (a key, and the cached ZDR verdict) so a refused
   send keeps its draft, then dispatches a store action. `messageSlice` loads `@/lib/services/turns` through a
   dynamic import at the call site, because the turn pipeline must not be in the boot bundle.
2. `src/lib/services/turns.ts` spawns the user and assistant messages, resolves auth, checks the
   Zero-Data-Retention (ZDR) gate, and hands off to `src/lib/agent/orchestrator/turn.ts`.
3. `src/lib/agent/compose.ts` assembles the request, which means system preambles, message history
   and tool definitions. Enabled modules contribute tools and preambles through
   `ModuleRuntime.compose`, and may set `loop: 'agent'` to demand the visible agent loop. Tool-based
   search runs the default loop instead (see below).
4. `src/lib/settings/resolve.ts` produces `ResolvedTurnSettings`, which carries the model, the
   clamped reasoning effort, and the effective search mode. Everything downstream reads the
   resolved values, never the raw chat settings.
5. `src/lib/agent/pipelineClient.ts` picks the transport client for the call's endpoint and builds
   the provider body.
6. Streaming responses feed `src/lib/agent/streamHandlers.ts`, which updates the store and
   checkpoints the partial assistant message to IndexedDB.

### Attachments

A file is stored once (`src/lib/attachments/prepare`): a plain-text or source-code file
(`src/lib/attachments/text.ts`) and a PDF whose text was read in the browser keep the text alone,
a PDF keeping its file only when there is none; audio keeps its data URL, and the base64
a model takes is cut from it at send time. A PDF locked by a password, or with no text and too
large to send as a file, is not attached, and the composer says why; a scan small enough goes as
the file, with a note that only some models read it.

`buildChatCompletionMessages` sends attachments with their message and counts them toward its
budget (`AttachmentProcessor.tokens`: a text file or PDF's text by its length, a flat amount per
image, recording and PDF page sent as a file), so an old one is dropped like any other words. The
newest message is always kept, whatever it costs. Only the two latest messages that carry files send
them in full; an earlier image, recording or file-only PDF is a line naming it (`[image: x.png,
shared earlier]`), so a long chat stops paying for every picture again each turn while follow-up
questions still see the latest ones. An image or recording the turn's model cannot take in
(`ResolvedTurnSettings.caps`) is a line saying so, wherever it sits in the history.

### Two invariants in the streaming path

**Token flushes are batched.** `src/lib/agent/streaming/accumulator.ts` hands words on every 32 ms,
on a frame. Nothing hurries it, a newline or a long piece included: a fast model writes several lines
within one frame, and an update nobody can see still costs a render.

**The partial message is checkpointed to IndexedDB during the stream.** A crash or a reload mid-reply
must not lose the text already on screen.

Preserve both when touching this path.

### The transcript

`MessageList` renders a `MessageCard` per message. A card is memoized on its message object and a few
booleans (is it last, being written, being edited), and gets everything it shares with its neighbours
from `useTranscript()`: the chat, the models, the display settings, and actions that read the store
when called and so never change identity. A word arriving re-renders one card.

The list measures itself in a `ResizeObserver`, after layout, and otherwise only when a turn starts
(`useMessageScrolling`). A finished reply keeps the component tree it was written in (`ReplyBody`),
so its end rebuilds nothing.

A draft, its words and its files, belongs to a chat (`src/lib/composer/drafts.ts`) and outlives the
composer showing it. What the next message is sent with is changed in one place for the composer's
buttons and its slash commands (`composer/nextMessage.ts`).

During streaming the UI renders through `StreamingMarkdown`, which memoizes completed blocks
(`src/lib/markdown/blocks.ts`) and re-parses only the growing tail. Never render the full document
per flush. A finished reply stays in `StreamingMarkdown`, its blocks under the same index keys, so
the end of a stream rebuilds nothing on screen. Only a reply with a link reference or footnote
definition (`rendersAsBlocks`) is parsed whole, because another block may use it. The `streaming`
prop on `Markdown` gates Prism caching, Mermaid rendering and image zoom, and reaches the renderer's
overrides through context, so the overrides keep their identity when it flips. Thread it through any
embedded renderer you add.

## Providers and keys

A call is described by a `ProviderEndpoint` (`src/lib/transport/endpoints.ts`) rather than by a
closed provider union.

```ts
type TransportKind = 'openrouter' | 'anthropic' | 'openai-compatible';

type ProviderEndpoint = {
  id: string;
  kind: TransportKind;
  label: string;
  baseUrl?: string; // required for openai-compatible
  apiKeyRef?: string; // a reference into the key store, never a key
  capabilities?: EndpointCapabilities;
  modelIds?: string[];
  titleModelId?: string;
  disableTitleGeneration?: boolean;
};
```

The set of transport _implementations_ is closed. Each has two halves, apart because the app lists
models as it opens and talks to one later: its model list (`src/lib/transport/catalogs.ts`) and its
chat client (`src/lib/transport/registry.ts`, loaded with the turn). The set of _endpoints_ is open. OpenRouter and Anthropic are frozen
built-ins, and the user adds OpenAI-compatible endpoints (Ollama, LM Studio, llama.cpp, vLLM) as
configuration.

Endpoint configuration is owned by `endpointSlice`, but auth resolution and body building are
synchronous and sit below the store. So the slice republishes into
`src/lib/transport/endpointRegistry.ts` on every mutation and on the persist merge. Read endpoints
from the registry rather than from the raw constants, because the registry is what carries the
user's own endpoints.

This design exists to enforce three rules.

- **A user endpoint's capabilities are authoritative.** An unlisted capability is never emitted.
  Name-regex capability inference applies only to the metadata-rich built-ins. A strict server
  rejects a whole request over one unknown key, so silence beats optimism. The user does not have
  to guess, though: `src/lib/openaiCompat/probe.ts` sends one tiny request per capability, each
  carrying exactly the field that capability gates, and the Providers panel offers to copy the
  verdicts into the toggles.
- **Model identity is `(endpointId, transportModelId)`.** User endpoint model ids are namespaced
  `endpoint:<slug>/<model>`. No upstream id has a colon in its first segment, which is what stops an
  endpoint slugged `openai` from shadowing OpenRouter's `openai/gpt-4o`.
- **A model scoped to a deleted endpoint fails closed.** `findModelEndpoint` is the non-throwing
  view for labels and body-shape decisions. `resolveModelEndpoint` is the request path and throws,
  because falling back to OpenRouter would ship a local-only history to a third party.

Keys are read synchronously from a cache in `src/lib/keys/store.ts` warmed by `loadKeys()`, which
both `bootstrapApp` and `loadModels` await so a slow IndexedDB read can never look like an
unconfigured app.

### Model families

The curated picks and every default name a **family**, not a model: OpenRouter's own alias ids
(`~anthropic/claude-opus-latest`, `~openai/gpt-luna-latest`), listed in
`src/lib/models/dynamicDefaults.ts`. The provider says what a family means today. OpenRouter lists
each alias with `alias_target`. The Claude API has no moving aliases, since every id is a pinned
snapshot, but its ids follow a documented `claude-{name}-{major}[-{minor}]` scheme and its list is
newest first, so the family resolves there by name. A pin covers an empty model list.

A chat stores the concrete id its family resolved to when it started, and every request names that
id, so pricing, capabilities, ZDR and prompt caching describe the real model and a conversation
never changes model underneath itself. When a family moves, `loadModels` says so once: new chats
take the new model, chats under way keep theirs. New chats start with the first family in
`DEFAULT_MODEL_PREFERENCE` that the user's providers serve (Claude Haiku, on OpenRouter or a Claude
API key, then GPT Luna). The tutor's default is a name of its own, `~dialogia/tutor`, which
`resolveDynamicModelId` reads as Claude Sonnet 5.6 on a Claude API key and Claude Haiku 5.5 elsewhere,
so a saved default is never mistaken for a model the learner chose. States saved before it had that
name cannot tell the two apart, so Learn says once that lessons moved to a dearer model, with a press
back (`tutor.movedFrom`). Haiku runs at high effort, which
its prompt was tuned at, unless the learner chose one; other models run at their own default. A chosen
model that is gone gives way to the same model from another provider, then to
`TUTOR_MODEL_PREFERENCE`. The Learn page and Settings say roughly what a lesson costs
(`modules/tutor/lib/lessonCost.ts`). The tutor model is one setting for every learning
session, so changing it moves tutor chats under way too. Neither default ever falls back to a model on the user's
own server while a built-in provider can serve one. Claude capabilities (adaptive thinking, effort
levels, caching) are likewise read from the id's generation, not from a list of ids.

## Tools and search

The tool registry (`src/lib/tools/registry.ts`) is open and keyed by string. An entry is
`{ definition, metadata, handler? }`, and `metadata.kind` is what the scheduler reads.

- `action` is ordinary. Any number may run per round (`web_search`, `web_fetch`).
- `content` runs at most once per round, after the round's other calls: it puts something in
  front of the user, so it should see the round's other changes.
- `meta` is always scheduled first.

Core owns the container and the kind vocabulary. A module owns its tools, registers them from its
turn half, and keeps its private metadata in `metadata.ext`, which only it may interpret. The
scheduler in `src/lib/agent/tools/scheduler.ts` knows about kinds, search dedupe and the per-round
search cap, and nothing else. Priority among competing content tools is delegated to the active
module's `ToolGate`.

Web search is two distinct mechanisms, kept apart on purpose.

1. **Provider-native search** is OpenRouter's `web` plugin, which the Anthropic transport
   reinterprets as that API's own `web_search` server tool. It is a field of the model request,
   needs no extra key, and is the default.
2. **Tool-based search** is a real `web_search`/`web_fetch` tool call against a third-party API,
   described by the `SearchProvider` interface in `src/lib/search/providers/types.ts`. Tavily is the
   first implementation. `web_fetch` is offered to the model only when the active provider
   implements `fetchPage`. A reply's searches share one list of sources, once per page, in the
   order found and capped at `MAX_SEARCH_SOURCES` (`mergeSearchResults`). Its numbers are the
   ones `[n]` cites everywhere: each `web_search` result tells the model its pages' numbers in
   that list, the system prompt after tools lists it, and the reply keeps it as `searchSources`.

`SearchMode` is an open string. A chat naming a provider this machine has no key for degrades to
native search rather than failing (`selectSearchMode`).

### Two turn loops

A turn with tools runs one of two loops in `src/lib/agent/streaming/`.

- **The default loop** (`streamingTurn.ts`, used by search and memory) streams every round into
  the reply and clears a round that calls tools, so the first round that answers is the reply.
  A cleared round's citations go with its words: native search is sent with every round, since
  its results ground only the request that carried them, so a round that led to tool calls
  would otherwise leave citations to pages the answer never read.
  Tool calls in a round run whatever the finish reason says. A round whose calls only save or
  forget memory notes, or name tools the turn never offered, keeps the reply's text instead
  (`keepsText`): the writes run, and the next round adds to that text after a blank line, with a
  follow-up that tells it not to repeat itself. It reads its own words and the results, so it can
  finish a preamble or correct a save that failed, and after a clean save it usually adds nothing.
  When none of those calls ran, the text is the reply and no further round is sent, unless it
  stops mid-thought.
- **The agent loop** (`agentLoop.ts`, requested by a module with `loop: 'agent'`) streams every
  round visibly into the one reply, a blank line between rounds. Tool calls present in a round
  run whatever the finish reason says, and every call gets a result: a handler returns a
  model-facing `result` (`{ ok: true, ... }` or `{ ok: false, error, hint }`) that the model reads
  and can correct itself from. A handler that returns `endsTurn: true` stops the loop without
  another model call. One that returns `endsTurn: 'after_text'` stops it the same way when the
  turn already has visible text; when it has none, the model reads the handler's
  `resultBeforeText` instead and gets one more round, with `tool_choice: 'none'`, to introduce
  what it showed. A turn that would end with no text and no card is asked once
  more, and fails with a reason if it is still blank. The
  loop is capped at `AGENT_MAX_ROUNDS`, and the last round is sent with `tool_choice: 'none'`.

In both loops a call runs only if the round that made it offered its tool (`scheduleTools`). The
registry holds every tool, so a call to one the turn withheld is refused like any other.

A tool registered with `metadata.replay: true` has its agent-loop rounds stored on the assistant
message as `Message.toolRounds`. `buildChatCompletionMessages` replays them on later turns as real
assistant tool calls and tool results around the reply text, and the token budget keeps or drops a
message together with its rounds, so a result is never orphaned. A request that offers no tools
(or an endpoint that does not declare tool support) gets that history folded back to text by the
transport, because a provider may reject tool traffic it has no definitions for.

## Feature modules

`src/lib/modules.ts` is the single list of enabled modules and the only place core may reach into
one. Removing a feature is deleting its directory and its entry in that file.

A module has two halves.

- **The boot half** is `storeSlice`, `settingsDefaults`, `panels`, `hasRightPanelContent`, `onBootstrap`, and the hooks core calls through
  `src/lib/modules.ts`: `onChatDeleted` (after a chat is deleted), `onEventsChangedElsewhere`
  (another tab changed a chat's stored event log), `onReplyRetracted` (awaited
  before a reply is regenerated, including an edit that reruns it), `onChatBranched` (awaited
  before a branch opens, with the source-to-copy message id map) and `latestExchangeOnly` (the
  module's record follows this chat's transcript, so regenerate and edit-and-rerun are offered
  and accepted only in the latest exchange; see `canRedoReply`), `messageHasContent` (the
  module shows something of its own with a reply, such as a card, so a reply with no text is
  not empty) and `playsFromScript` (the module plays this chat from words written in advance: no
  model is named or asked, nothing is redone, and its `scriptedReplies` panel stands in the
  composer's place). It is statically imported.
- **The turn half** is `load()`, returning a `ModuleRuntime` with `registerTools`, `compose`,
  `planning` and `turnEffects`. It is loaded on demand with the turn pipeline. `compose` receives
  the turn's store, so a module can read (and first load) its own slice, and may return a
  `messagePatch` that core sets on the turn's assistant message.

Two things must not be undone.

- **`AppModule.load` must stay a dynamic import.** It is what keeps a module's turn half out of the
  boot bundle, and making it static puts that whole turn half back in.
- **Module panels must stay lazy (`lazyComponent`).** Panel components import the store, which imports
  `@/lib/modules`, so a static import there creates an initialisation cycle. That is worse than a
  bundle regression.

UI mounts go through `ENABLED_MODULES[].panels` against typed slots resolved by
`src/components/ModuleSlot.tsx`. Module turn effects accumulate message fields that core applies as
one combined patch, so a module never has to care whether `onPlanResult` or `beforeStream` fires
first.

`src/lib/types/tutor.ts` and `src/lib/types/learningPlan.ts` stay in core by design. Core declares
the shapes it persists: `TutorEventRecord`, the envelope of a row in the `tutorEvents` table (the
repository validates only that), `Message.tutorSeq`, `Message.ledger`, and the pre-rebuild fields
(`Message.tutor`, `Message.learnerModel`, `Message.planUpdates`, the plan and learner model in
`ChatSettings.features.tutor`), which are kept readable but are read only by the tutor's one-time
legacy import. The module owns all behaviour.

The boot half is kept thin in turn: the tutor's slice holds the sessions and hands every operation to
`store/tutorLog.ts`, which loads, with the engine and its validation, the first time a chat needs it.

### Long-term memory

Memory is core, like chats and folders: notes in words, kept in folders, which the person reads
and edits on the Memory page (`src/components/memory/`) and, later, the model reads and writes
through tools. `memorySlice` owns it in the store and loads all of it at startup, since it is
small; the pure rules (built-in folders, reading order, how long a forgotten note waits) live in
`src/lib/memory/notebook.ts`. Two folders always exist under fixed ids, About you and Learning. A
forgotten note keeps its row with `forgottenAt` set and is deleted for good on the first load 30
days later. A load also mends what could not be shown: a folder under a missing parent, or inside
itself, moves to the top, and a note whose folder is gone moves to About you. Backups carry memory;
keys stay out, as ever.

The model reads and writes memory in every chat that has it on (`ui.memoryEnabled`, and a chat's
`features.memory`, switched in its composer). `buildMemoryPreamble` (`src/lib/memory/prompt.ts`)
puts About you in full and one index line per other folder into the stable preamble, so the index
changes only between turns. The `memory_read` / `memory_save` / `memory_forget` tools
(`src/lib/tools/core/memoryTools.ts`) are offered only to a model known to call tools, because a
user's own server that did not declare tools would reject every request over them; there memory
is read-only. Offering them runs the turn in the default tool loop. What a call changes is
decided purely in `src/lib/memory/writes.ts`, and each change is kept on the reply as
`Message.memoryWrites` (a per-version field, never sent to a model), which the reply shows as a
quiet line with Undo (`undoMemoryWrite`). Undo acts only while the note is as that write left it,
so nothing written since is lost, and takes a new note back by forgetting it.

Consolidate (the Memory page's header) sends all of memory to the model new chats start with and
asks for a plan of operations as JSON: merge, rewrite, move, forget, new_folder, describe,
remove_folder, each with a sentence for the person. The app applies the plan itself
(`src/lib/memory/consolidate.ts`): an operation naming a note or folder that is not there,
breaking a rule (a built-in folder removed, a folder removed that still holds live notes or
subfolders), or without its sentence, is skipped and counted: the report says how many, and never
calls memory tidy when something was proposed. Each line of the report opens the note or folder it
changed. The plan is applied only if memory has not changed while the model answered (checked again
inside the write, against the rows the plan read, so another tab's change not yet heard of here
is never written over), and an
answer that cannot be read, or was cut off, is a failed pass that names the model as the cause. The request passes
the zero-data-retention guard a turn does. The pass keeps the rows it wrote and the same rows as
they were, under KV `memory:lastConsolidation` with its report, so Undo works even after a reload,
until the report is put away. Undo puts back only rows still exactly as the pass left them, and
says so when it left some alone.

Numbers about learning are never copied into memory. The Learning folder lists a module's records
(`AppModule.learningRecords`), read fresh each time the page opens: the tutor turns each tutor
chat's folded log into its plan's path and what is shown of it, so memory can never disagree with the Hub.
A tutor chat with memory switched off in its composer has no record (`isSharedTutorChat`). Without
the tutor, Learning simply holds notes.

### The tutor

The tutor's state is one append-only event log per chat, folded by the pure engine in
`src/modules/tutor/engine/` (`state = fold(events)`). The store slice keeps
`tutorSessions[chatId] = { events, state, loaded }` and has one mutation entry point,
`dispatchTutor(chatId, command, { by, messageId })`, which runs the engine's `step`, appends the
events in memory and then to Dexie. Dispatches for a chat run one after another, so a learner's
click and the tutor's tool calls in the same turn can never decide against a stale state. A log
position holds one event (a unique `[chatId+seq]` index): an append that meets a position another
tab took writes nothing, and the slice reloads the log and decides the command again, once. A
write that fails keeps its events in memory and sends them again, first, with the chat's next
write, so the disk never has a hole under later events. A deleted chat's in-flight dispatch writes
nothing more, and a backup import (which reruns bootstrap) forgets every session. The tutor's
tools are the engine's; each handler parses the call into a command and dispatches it.
The UI renders from the same log: cards from their `*_given` / `plan_proposed` events by message id,
the checklist lines under a message from the marks its events made, a chapter break from its
`topic_completed` event and the first topic started or reopened after it (what the learner chose at
that seam, and the list they chose on: current while the seam is open, fixed once it closes,
whatever became of the topic later). A learner action that needs the tutor's
answer (a finished card, approving the plan, Go on) dispatches its command and then sends a
visible user message with `Message.ledger` set, which the transcript shows as a quiet line and the
model reads as an ordinary message; quiet corrections only dispatch. The lines' words live in
`src/modules/tutor/lib/ledger.ts`, shared with the simulator.

The log follows the transcript, and one rule keeps the two agreeing: **in a tutor chat only the
latest exchange can be redone.** Core regenerate and edit-and-rerun replace a reply in place and
keep every later message, so redoing an earlier reply would take back its cards and evidence while
later replies and ledger lines still described them. Regenerate and Edit are therefore offered
(and accepted, in the store and the turn service) only for the last user message and its replies.
Regenerating that reply appends a `reply_retracted` event, and `fold` drops every earlier event
carrying its message id: the turn's own events and the learner's answers to its cards. Nothing
later can refer to them, because nothing comes later. The reply is then rerun as a whole turn
(fresh state block, tools, agent loop), so a card comes back as a card. Branching copies the
log's share of the copied messages to the branch (`branchEvents`): events of copied messages under
the copies' ids, none of later messages, and unattached events (quiet corrections) up to the
latest position a copied message accounts for, and never short of the legacy import; positions
keep their numbers so `tutorSeq` holds. The legacy import belongs to no reply, so no retraction
reaches it; a proposal still pending at import is a `plan_proposed` on its own reply.

Cards (quiz, intake, diagnostic, plan proposal) are `content` tools that end the turn after text,
so a card put up without a word gets one round to introduce it; state tools are `action` tools. Tool arguments are parsed leniently (`engine/tools/leniency.ts`): placeholders in
optional fields and fields that do not apply are dropped and named back in the result as
`adjusted`; only what changes a call's meaning is refused, with a hint naming the field and its
valid values.
A plan proposal closes an unanswered intake, so a learner who skips the questions is not kept
waiting on the card.

**The app keeps the lesson's checklist; the model teaches.** Each topic is a list of lines: its
objectives, and up to three mix-ups people new to it often have. `engine/checklist.ts` reads the
list from the log and holds the rules. Two right answers of the learner's own, in separate turns,
tick a line. After four turns in a row on it, or six in all, a line is left and other work comes
first; the questions of one quiz are one turn, and "I don't know" is a turn too. A topic has its turns
as well (`topicTurns`, eight for two skills): then it closes with whatever is still open, so that one
hard topic can't take the lesson. The skill they came for (`goalSkill`, the objective closest to the
tutor's words for it) is due by the sixth answer, whatever topic is open, and stays due until an
answer to it is marked, because the app can't know that the tutor asked. Two misses in a row call for a worked example. A mix-up they have shown is asked before anything else
and takes two right answers; a likely one nobody has shown takes one, and is shown to the learner
only as a count, since its words would give the answer away. The state block names the line to ask,
and what comes next if the answer is right or wrong, so the tutor's reply never waits for a mark. A
topic closes as done only when every line is ticked or left.

The tutor has no tool that says what a learner showed. After a reply is done, a separate request
marks the typed answer it was to (`agent/marker.ts` asks, `agent/marking.ts` runs it through the
module's `afterReply`): Claude Haiku where it can be reached, the chat's own model elsewhere. A
mark is an `answer_marked` event on that reply, so writing the reply again takes the mark back and
marks anew. Nothing waits on it but the next reply, for up to three seconds; a mark that fails
marks nothing. Quiz answers are marked by the engine, on the objective each question names. A reply
that closes a topic comes before the mark on the answer it is to, so `complete_topic` there takes
that answer as right (`CommandContext.answering`).

Nothing is marked or paced without a plan. So when the learner types past an open first plan twice,
neither approving nor declining it, the app begins it (`ignoredProposal`, `start_plan`), and the card
says so. A change to a plan already in force always waits for them.

The learner has the last word: `say_line` ticks a line ("I know this", until an answer says
otherwise) or opens a ticked one again. What they say they know is never counted as shown.

A wrong belief nobody asks about stays, so the state block keeps the tutor asking about new ones. It
lists the questions of a skipped diagnostic through teaching, to be asked in chat when their topic
comes.

Tutor chats build on one another. A plan has an optional `subject`, and until a chat has a plan its
state block lists the learner's other tutor chats (the five most recently studied, from the same
records memory's Learning folder shows), so the tutor can reuse a subject and set `carriedFrom` on a
topic the learner already studied elsewhere. This is memory, so a chat without it (`memoryOnInChat`)
is shown no other chat and carries over from none. On approval such a topic starts from the source
topic's estimate, capped at `CARRIED_MAX`, as `placement` evidence; it ticks nothing, so the
learner shows the topic again here. Another chat's log is outside data: the store loads
the chats a command names (`otherChatsRead`) and passes their states to `decide` as
`ctx.otherChats`, and the `evidence_recorded` event stores what was read (`carriedOver`: chat,
topic, estimate, when studied), so `fold` replays it without them. An unknown chat or topic, or one
with no estimate, is dropped and named back in the result's `adjusted`.

Beside the list the engine keeps evidence and an estimate per topic, from the same answers. The
evidence dates and spaces reviews. The estimate is shown to nobody: it carries over to later chats,
and logs older than the checklist have nothing else. Their notes stay readable in the Hub, and tick
nothing.

Reopening a topic (more practice at a chapter break, or taking it up again) keeps its ticks, and
asks each line once more before it can close again.

A model writes a quiz or diagnostic item in its schema's order, so the explanation comes before the
choices, and the choices before the key. `correct` lists every choice that is right, and parsing
(`engine/tools/parse.ts`) sends back a card where any item marks more than one.

Every tutor turn runs the
agent loop, reads a state block rendered from the log, and records on its reply
(`Message.tutorSeq`) the log position it saw, so the next turn can tell the tutor what the learner
changed since. The block goes with the learner's latest message, in a tag of its own ahead of their
words (`ModuleComposeContribution.turnNotes`), and is not replayed. Every tutor tool is offered all
lesson; the block says which are open, and the engine refuses the rest with a hint. Providers reuse a
request only up to its first change, so a state block or a tool list that changed ahead of the
conversation made each turn pay for all of it again.

Spaced review is derived from the log, never stored (`engine/review.ts`). A topic's own answers
(quiz, diagnostic and observed; not a placement, a correction or pre-log history) group into
sittings at least six hours apart, and the topic is expected to hold for a day after the first. A
later sitting answered cleanly adds 1.5 times the days since the one before (so a refresher taken
when due multiplies the interval by about 2.5), a mixed one keeps the interval, and one with more
misses than right answers starts it again. A topic the learner worked on comes due when its
interval runs out (six hours early, so evening study is due the next afternoon), or at once when
they flagged it; one they left (skipped) or declared known never does. Given the request's time
(`RenderOptions.now`) and when the conversation last moved (`lastExchangeAt`), the state block
dates each studied topic, says when the learner is back after a break, and lists what is due.
`give_quiz` takes a `topicId` for a refresher on a topic already studied, once per topic per
sitting: its `quiz_given` carries `review: true`, spends no quiz budget, and its answers count
toward the topic, which stays done. A tick never fades with time alone, since a count that
moved without evidence would be a change nobody can explain. The Hub lists the chat's due topics
with Review now (a ledger line, "Asked to review: …"), and the Learn page lists them across tutor
chats through the `welcomeBelow` slot, read from the learning records
(`LearningTopic.dueForReview`), so a chat with memory off is offered only in its own Hub.

#### The sample lesson

Someone with no key can play a lesson from the welcome page (the `welcomeTry` slot). It is an
ordinary tutor chat, saved like any other, in which a script takes the model's place:
`src/modules/tutor/sample/script.ts` is a table of beats, each saying what the tutor says, which of
its tools it calls, how the visitor's reply is marked, and where each reply leads. `player.ts` writes a beat into the chat and sends its
tool calls through `dispatchTutor`, so the plan, the quiz, the checklist and the
corrections are the real engine's and need no copy to keep in step. `tests/sampleLesson.test.ts`
walks every path and fails on any call the engine refuses.

The chat's place in the script is `settings.features.tutor.sample`, saved with the exchange that
reached it, so a page closed halfway comes back to the same choice. The plan cannot be edited there
(`planEditable: false`), since a reordered plan would leave the script talking past the visitor, and
memory is off, so it is never listed as something studied nor offered as a refresher. A ledger line
in it goes to the player instead of starting a turn (`ui/ledger.ts`). Its words are a catalogue of
their own (`sample/words/`), fetched with the lesson.

## Languages

The app speaks English (the source), Italian, French, Spanish, German, Brazilian Portuguese and
Greek. Every word on screen comes from a typed catalogue: `src/lib/i18n/messages/en.ts` for core,
`src/modules/tutor/i18n/en.ts` for the tutor and `src/modules/tutor/sample/words/en.ts` for its
sample lesson, so deleting the module deletes its words. Each other language is a file typed from
the English one (`Translation<typeof en>`), so a missing key, an extra one or a plural written as a
plain string fails the type check, and `tests/i18n.test.ts` checks placeholders and plural forms
too. Components call `useT()` (it re-renders them when the language changes); code outside React
calls `t()` when it speaks. `{name}` is a placeholder, an object of forms is a plural chosen by
`Intl.PluralRules`, and `t.rich` puts elements in placeholders. Numbers, money, dates and lists go
through `src/lib/i18n/format.ts`, in the reader's own regional variant of the language shown.

`src/lib/i18n/**` imports nothing above it, so every layer may use it. English ships in the boot
bundle; another language is fetched before the first render (`src/main.tsx`) and on a switch, each
registered catalogue at once, so no screen mixes two. The setting is `ui.language` (`'auto'` or a
locale), and `<html lang>` follows it.

Some English is data, not words on screen, and must stay as it was written: a chat's default title
(`DEFAULT_CHAT_TITLE`) and a branch's marker, the built-in memory folders' names, the notice
constants code compares and stores (a reply's `cutOffReason`), and the engine's evidence notes.
Each is turned into the language shown where it is displayed (`displayChatTitle`, `folderName`,
`resolveNotice`, `readableNote`). Prompts stay in English; the tutor, and Memory's consolidation
report, are told the app's language (`appLanguageForModel`) so a learner is taught in theirs. The
default system prompt already answers in the language the person writes in.

Neither Newsreader nor Plus Jakarta Sans draws Greek: `styles/fonts.css` adds Source Serif 4 and
Manrope under the same family names with a Greek `unicode-range`, fetched only when Greek shows.

## What keeps it fast

Three things guard it, since none of this shows until someone with years of chats opens the app on a
phone.

- **`bun run budget`** fails when a first visit's JavaScript or CSS outgrows its limit (CI runs it).
- **`bun run bench`** drives a production build seeded with 400 chats and 9,600 messages, on a CPU
  slowed four times, and prints what a person feels: opening, switching chats, typing, searching, a
  long reply. `--json FILE` keeps the numbers to compare two builds; `--trace FILE` records the reply
  for the browser's profiler.
- **The rules under "Speed" in [AGENTS.md](AGENTS.md)**, each of which was once broken.

What loads when:

| When                        | What                                                                        |
| --------------------------- | --------------------------------------------------------------------------- |
| First screen                | React, the store, Dexie, the shell, English                                 |
| At once, in parallel        | The markdown renderer, the animation engine, the chosen language            |
| Idle                        | Settings, the latest chats' messages                                        |
| First use                   | The turn pipeline and chat clients, the tutor, each dialog, backup checks   |
| First message that needs it | KaTeX, a code language's grammar; Mermaid's diagram engines, the PDF reader |

The service worker downloads the app on a first visit, so it opens and answers offline (from a local
server). Only the last two, the heaviest by far, are left out: they are built into
`assets/on-demand/` and kept from their first use. Anything any reply may need belongs in the
download, because someone running a model on their own machine may have no internet to fetch it from.

A chunk that will not load is survived by whatever asked for it: code and prose stay plain, a diagram
or a dialog says it did not come. Components load through `lazyComponent` (`ui/lazy.ts`), which sees to
that; a bare `React.lazy` would hand the failure to `CrashBoundary`, and the app with it. The notice
that says so ships with the app. `ui/newBuild.ts` reloads the page only when the site really serves a newer build,
and never over a reply being written.

## Deployment

`bun run build` emits `dist/`, a static site. There is no worker, no API route and no environment
the deployment has to carry, because every provider call leaves the visitor's browser with the
visitor's own key. `wrangler.toml` describes a Cloudflare Worker with no code of its own that
serves `dist/` as static assets, with the SPA fallback set there; other hosts need the equivalent
rule.

Client config is `import.meta.env.VITE_*`, inlined at build time, and none of it may be a secret.
`isProd()` reads the build mode. The tutor simulation CLI is the one place a key comes from the
environment, and it runs in Node, never in the page.

## Threat model, briefly

A browser-held key is readable by the page holding it. That is inherent to bring your own key
(BYOK), and no storage choice changes it. These are the controls that keep the door closed.

- `rehype-raw` is absent and lint-banned, so react-markdown escapes raw HTML in model output.
- `dangerouslySetInnerHTML` appears once, in the code-block renderer, fed only by
  `components/markdown/prism.ts`: Prism's output, which it escapes, or the escaped source.
- Mermaid runs with `securityLevel: 'strict'`.
- Link hrefs pass through react-markdown's default `urlTransform`, which strips dangerous
  protocols. This matters because citation markers inject search-result URLs, which are
  attacker-influenced.
- `sanitizeEndpoint` always derives `apiKeyRef` from the endpoint id and ignores the persisted blob,
  so an imported backup cannot point a hostile base URL at a built-in endpoint's key.
- A backup's servers pass `guardImportedEndpoints`: a server already here keeps its own address
  and kind, and one whose id a key still waits under comes in under a new id, so a file cannot
  point a hostile base URL at a custom server's key either.
- A backup is read and checked before anything is written, and its confirmation quotes the default
  instruction and the memory notes it would add. Imported notes are marked `author: 'model'`
  unless the same words are already here as the person's. ChatGPT and Claude exports bring chats
  and messages only.

## Where things live

| Concern                  | Path                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------- |
| App shell                | `index.html`, `src/main.tsx`, `src/components/{App,AppOverlays}.tsx`                        |
| Transcript               | `src/components/chat/MessageList.tsx`, `src/components/message/**`                          |
| Composer                 | `src/components/chat/Composer.tsx`, `src/components/composer/**`, `src/lib/composer/**`     |
| React tree               | `src/components/**`                                                                         |
| Store and persistence    | `src/lib/store/**`                                                                          |
| Turn lifecycle           | `src/lib/services/**`, `src/lib/turns/**`                                                   |
| Compose / plan / stream  | `src/lib/agent/**`                                                                          |
| Tools                    | `src/lib/tools/**`                                                                          |
| Search                   | `src/lib/search/**`                                                                         |
| Endpoints, auth, clients | `src/lib/transport/**`, `src/lib/{openrouter,anthropic,openaiCompat}/**`, `src/lib/auth/**` |
| Keys                     | `src/lib/keys/store.ts`                                                                     |
| Long-term memory         | `src/lib/memory/**`, `src/lib/store/memorySlice.ts`, `src/components/memory/**`             |
| Chat persistence         | `src/lib/db/**`                                                                             |
| ChatGPT / Claude import  | `src/lib/historyImport/**`, `src/lib/settings/transfer.ts`                                  |
| Cross-tab sync           | `src/lib/sync/tabChannel.ts`, `src/lib/db/announce.ts`, `src/lib/store/tabSync.ts`          |
| Feature modules          | `src/modules/**`, listed in `src/lib/modules.ts`                                            |
| Languages                | `src/lib/i18n/**`, `src/modules/tutor/i18n/**`                                              |
| Styles and tokens        | `styles/**`                                                                                 |
