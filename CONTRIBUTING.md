# Contributing

Thanks for looking. Dialogia is a small codebase with a few load-bearing rules, and this page is the
short version of them.

## Getting set up

```bash
bun install     # packageManager is bun@1.3.2
bun run dev     # http://localhost:3000
```

No configuration is needed. The welcome page asks for a provider key or the address of a local
server, and you are running. See [README.md](README.md) for the optional build-time
defaults.

## Commands

| Command                   | What it does                                                                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run dev`             | Vite dev server.                                                                                                                                                           |
| `bun run build`           | Static bring-your-own-key (BYOK) build into `dist/`.                                                                                                                       |
| `bun start`               | Preview a production build.                                                                                                                                                |
| `bun run lint:types`      | `tsc --noEmit`. There is no emit step, so this is the whole type check.                                                                                                    |
| `bun run test`            | Node's test runner over `tests/**/*.test.ts` and `src/**/*.test.ts`.                                                                                                       |
| `bun run lint`            | ESLint, including the layer boundaries.                                                                                                                                    |
| `bun run format`          | Prettier.                                                                                                                                                                  |
| `bun run knip`            | Dead-code gate. See below.                                                                                                                                                 |
| `scripts/ci.sh`           | All of the above and the hygiene check, side by side. A check that fails prints its output.                                                                                |
| `bun run e2e`             | Browser tests (Playwright) against the mock model, in Chrome's engine and Safari's. See Testing.                                                                           |
| `bun run upgrade`         | Builds, then takes someone with a history in the live build through this release and back. See Testing.                                                                    |
| `bun run budget`          | What a first visit downloads, against its limit. Reads `dist/`, so build first.                                                                                            |
| `bun run bench`           | Builds, then measures opening, switching, typing, searching and a long reply for someone with years of chats. See "What keeps it fast" in ARCHITECTURE.md.                 |
| `bun run mock-llm`        | The mock model on :3999, to try the app by hand without a key.                                                                                                             |
| `bun run smoke:providers` | Real calls to the Claude API and OpenRouter through the app's transports (keys from `.env.local`): models, stream, tool round trip, Stop, a bad key. A fraction of a cent. |

**`bun run test` always runs the whole suite.** Passing a file path does not filter it. The suite
takes a few seconds, so run all of it.

Run `scripts/ci.sh` before asking for review. It must be green.

**The dead-code gate runs knip twice.** The first run counts tests as importers and fails on any
file, dependency or export that nothing imports. The second is `--production`: tests do not count,
so production code that only a test reaches fails too. An export that exists for tests, such as a
cache reset or a registry read, says so with a `/** @internal */` JSDoc tag, which the production
run accepts. Anything else only a test uses should be deleted along with its test.

### A note on `bun start`

`vite preview` shares the dev origin, so previewing a production build registers the progressive web
app (PWA) service worker on `localhost:3000`, and later `bun run dev` visits get served the stale
precached shell. The dev server ships a self-destroying `/sw.js` to recover from this. If the app
behaves like it is running someone else's build, that is why.

## Conventions

- **Path aliases always.** Use `@/components/*`, `@/lib/*`, `@/modules/*` and `@/data/*`. Never a
  long relative climb.
- `src/components/` is PascalCase files with named exports. `camelCase` for functions and
  variables, `SCREAMING_SNAKE_CASE` for module-level constants.
- Prettier settings are single quotes, semicolons, trailing commas, width 100.
- **Comments only for constraints the code cannot express.** Match the sparse density already
  there, and do not narrate what the next line does.
- Many `src/lib` modules open with a two-line `// Module:` / `// Responsibility:` header. Keep one
  accurate when you change what that file is for, and add one when a new module's purpose is not
  obvious from its name.
- Make focused changes. No drive-by refactors and no broad renames. Note the opportunity instead.
- **No words in JSX.** Add a key to `src/lib/i18n/messages/en.ts` (or the tutor's `en.ts`), then
  to every other language in the same folder, following `GLOSSARY.md`; `tests/hardcodedText.test.ts`
  fails on text written straight into JSX, and the type check on a language that lacks the key.

## Boundaries you cannot cross

ESLint enforces the layer graph, and a violation fails review even when types pass. The rules live
in `eslint.config.js`, and [ARCHITECTURE.md](ARCHITECTURE.md) explains why each exists. Here is the
short list.

- `src/lib/db/**` must not import agent, store or components.
- `src/lib/agent/**` must not import UI components or `src/lib/services/**`.
- `src/lib/transport/**` and the provider clients must not import `src/lib/agent/**`.
- `src/components/**` must not import transport clients, server-only modules, or `rehype-raw`.
- Nothing outside `src/lib/modules.ts` may import `@/modules/*`, whether statically, dynamically, or
  through a relative path. All three are checked.

If a helper is needed on both sides of a boundary, it belongs in a layer both may import.

## Things that will bite you

These are not style preferences. Breaking one of them causes a real regression that tests may not
catch on their own.

- **Only the open chat's messages are sure to be in memory.** Work over all of them goes to the
  repository.
- **Token flushes are batched** (32 ms, on a frame) and **the partial assistant message is
  checkpointed to IndexedDB during the stream.** Preserve both when touching the stream pipeline.
- **A finished message must not re-render while another is written.** Pass a card its own facts; put
  what all of them share in the transcript's context, and keep its actions' identity.
- **Do not measure the page as words arrive.** Reading a size in an effect forces the browser to lay
  out the whole reply again.
- **`AppModule.load` must stay a dynamic import** and **module panels must stay `lazyComponent`.** The
  first keeps a module's turn half out of the boot bundle. The second avoids an initialisation cycle
  through the store.
- **Persisted key names are a compatibility surface.** Users' `localStorage` and IndexedDB must
  survive every change. Rename nothing without a migration, and keep
  `tests/persistedStoreCompat.test.ts` passing.
- **Never emit an ungated field for a user-configured endpoint.** A strict OpenAI-compatible server
  rejects the whole request over one unknown key.
- **Never introduce `rehype-raw`.** Model output is untrusted and a user's own provider keys live in
  the same origin.

## Testing

Plain `node:test` with `assert/strict`, run through `tsx`, over `fake-indexeddb`: a test that saves
something uses the app's own schema and queries. `freshDb()` (`tests/helpers/freshDb.ts`) gives one of
its own. Files are named `*.test.ts`, the only
pattern the runner and knip match, and live either in `tests/` or beside the code they cover.

- **No network in tests.** Stub `fetch` with `tests/helpers/mockFetch.ts`.
- Work that finishes on its own time is waited for with `until(() => condition)`
  (`tests/helpers/until.ts`), not a fixed sleep.
- Build store state from `buildStoreInitializer()` rather than hand-writing a state literal. There
  are no mirrors to maintain and there should not be new ones.
- Pure logic in `src/lib/**` is the preferred surface. That means selectors, request builders,
  stream handling, store mutations and capability gating.
- A bug fix should land with a test that fails without it.
- Network faults go through `tests/helpers/faultyResponse.ts` (a stream cut short, gone quiet, or
  failing mid-chunk) rather than a stream that ends cleanly.

**Browser tests.** `bun run e2e` builds the app, serves it on :4318 with the mock model from
`e2e/mock/server.ts` on :4399, and drives the critical journeys: first run,
a wrong key then a right one, streaming, Stop, a connection cut mid-reply, a provider error and Try
again, a whole tutor lesson, two tabs, export and import, a ChatGPT export brought in, and the phone layout. Both
ports are fresh origins, so no key or chat of yours is ever in reach. A run already listening there
is reused outside CI, so a second checkout running at the same time sets `E2E_APP_PORT` and
`E2E_MOCK_PORT` to ports of its own. Specs are `e2e/*.spec.ts` (`*.phone.spec.ts` run at phone size) and fail on any uncaught
page error or `console.error` the test did not declare with `expectedError`. Find elements by role
and the English words in `src/lib/i18n/messages/en.ts`. The mock's markers (`[cut]`, `[stall]`,
`[status=500]`, `[delay=ms]`, `[tick=ms]`, `[think]`) shape one reply; the top of the file lists
them. A request that offers the tutor's tools is answered by a scripted tutor (`e2e/mock/tutor.ts`).

There are four projects: `desktop` and `phone` in Chromium, `safari` and `iphone` in WebKit, the engine
of every browser on an iPhone. `bun run e2e --project=desktop` runs one, for a quick look. The
browsers come from `bunx --bun playwright install chromium webkit` (without `--bun`, Playwright 1.58
never finishes unpacking on Node 24.16). CI runs an engine per job, apart from `scripts/ci.sh`, and
keeps traces of failures; on your own machine, run the test that failed again with `--trace=on`. The
run takes most of the cores but gives way (`nice`) to whatever else you are doing.

**The upgrade check.** `bun run upgrade` serves the live build (what `release` points at, or `--from
REF`) with a history in it, puts this checkout's build in its place, and goes on as a returning
visitor would, service worker and all, in both engines. The chats, folders, memory, lesson log, key
and servers must all be there, an old chat must take a new reply, and going back must work too. Run it
when you touch what is stored, the service worker, or how the app starts. A new kind of saved thing
gets a row in `seedTheRest` and `KEPT`.

**Accessibility scans.** `e2e/a11y.spec.ts` and `e2e/a11y.phone.spec.ts` run axe
(`@axe-core/playwright`) over the main screens (welcome, a long reply, the model picker, every
Settings page, Memory, Learn, a tutor quiz) in the light and dark themes, at desktop and phone
size, against WCAG 2.x A and AA including 2.2's target size. A serious or critical violation fails
the run; each scan's full report, with what axe could not decide, is attached to the test. A new
screen worth guarding gets a test in `e2e/a11y.ts`.

## Simulating tutoring sessions

`bun run tutor:simulate` is the tutor's automated QA harness. It runs one session through the
app's own store, engine and agent loop in Node, with the in-memory database, and an LLM playing a
student from one of the paper's four scenarios (`--list`). The student answers cards the way the
UI does, with learner commands followed by the UI's short message, so the whole protocol is
exercised. It needs `OPENROUTER_API_KEY` in the environment, `.env.local` or `--env-file`, and a
short run costs well under a cent.

```bash
bun run tutor:simulate -- --scenario linear_equations --turns 6 --check
bun run tutor:simulate -- --scenario bayes_rule --plan-editable=false --learner-edits
bun run tutor:simulate -- --help
```

Each run writes a JSON transcript (every exchange, tool call, request, learner action, the final
event log and folded state) and a readable report to `tmp/tutor-sim/`. `--check` exits 1 when a
protocol health check fails: a tool error the tutor never fixed, a card the learner could not
answer, evidence recorded twice for one answer, a reply that gained on a topic it noted a
misconception on that its answer showed, mastery outside [0, 1], an answer key in replayed
history, a request without the state block, a reply that says the same paragraph twice (often a
round's text written again after its tool results), no approved plan in time, or a stalled topic: one the
engine would let the tutor complete as mastered, left open for `--close-within` tutor turns. A run
in which no topic got that far (the student kept erring) is reported as not judged, since it
measures the student rather than the tutor. The harness itself is covered by
`src/modules/tutor/tooling/simulation.test.ts`, with scripted models and no network.

## Pull requests

- Imperative, concise commit subjects. Explain _why_ in the body when it is not obvious.
- Describe the change and the reasoning. Screenshots or a short GIF for anything visual.
- Keep [ARCHITECTURE.md](ARCHITECTURE.md) in sync when a flow changes. For visual work, colours
  come from `styles/tokens.css` via `color-mix`, and that CSS is the design's source of truth.

## Releasing

`main` is where work happens and is never deployed directly. `release` is a pointer to what is live
on dialogia.dev. On every push to it, `.github/workflows/release.yml` runs all of CI, the browser
tests and the upgrade check included, and only if it passes builds and deploys the Worker, using the
`CLOUDFLARE_API_TOKEN` repository secret. Ship by fast-forwarding `release` to `main` once the
changes queued there are worth a deploy.

In Cloudflare, the `dialogia` Worker has "Disable builds" on (Settings › Builds) on purpose. Its
production branch is `main`, so without that every push to `main` went live, tests or not. Leave it
on, or a release can go around its checks. Cloudflare still builds the other branches, but only
uploads them; nothing it builds reaches dialogia.dev.

```bash
git log --oneline release..main   # what is queued
git push origin main:release      # ship it
```

Never commit to `release` directly and never let it diverge from `main`. If a push is refused as a
non-fast-forward, `release` has drifted, and the fix is to reconcile it with `main`, not to force it.

## Removing the tutor

Tutor mode is a module, and that is meant to stay true. Deleting `src/modules/tutor` plus its entry
in `src/lib/modules.ts` should leave a compiling, building, working chat app. The only remaining
errors should be in tests that assert tutor behaviour, which a fork would delete too. If a change
makes that false, it has broken something worth fixing.
