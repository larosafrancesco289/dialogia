# Dialogia

A local-first chat and tutoring workspace for whatever models you already pay for. Your keys stay in
your browser, and so do your conversations. The whole thing is a static site you can host anywhere,
and it will run entirely against a model on your own machine if you want it to.

![Front page](assets/frontpage.png)

## What it does

- **Bring your own key (BYOK).** Paste an OpenRouter or Anthropic key and start chatting. The key is
  stored in this browser's IndexedDB and is never included in an export.
- **Or bring your own server.** Point it at Ollama, LM Studio, llama.cpp or vLLM and never talk to
  a hosted provider at all.
- **Everything stays local.** Chats, messages and folders live in IndexedDB. There is no account,
  no sync, and no server at all.
- **Try it with no key.** The welcome page has a three-minute sample lesson, written in advance, with
  the tutor's real plan, quiz and checklist.
- **Tutor mode.** An optional structured-learning mode. It generates a plan, keeps a checklist of
  what you have shown, asks what comes next, and brings a topic back when it is due for a refresher.
- **Memory you can read.** The model notes what it learns about you, in plain words, in folders you
  can open, edit and undo. The notes are kept in this browser, and any chat can be kept out.
- **Bring your old chats.** Import the export ChatGPT or Claude gives you, as the `.zip` it came in.
- **Real model control.** A curated picker with favorites, per-model capability flags, reasoning
  effort per turn, and optional Zero-Data-Retention (ZDR) enforcement.
- **Rich input and output.** Images, audio, PDFs, and text or source files go in. Markdown with
  syntax highlighting, KaTeX and Mermaid comes out, and a reply can be read aloud.
- **Grounded answers.** Provider-native web search with any model key, or tool-based search through
  OpenRouter or your own Tavily key.
- **Seven languages.** English, Italian, French, Spanish, German, Brazilian Portuguese and Greek. The
  app follows your browser until you choose one in **Settings › Appearance**.
- **The numbers, when you want them.** Turn on **Show reply details** in **Settings › Appearance** and
  each reply carries its model, time to first token, token count, tokens/sec and cost.
  **Settings › Data** adds up the replies and what they cost.

![Chat](assets/chat.png)

## Quickstart with your own key

```bash
bun install
bun run dev
```

Open http://localhost:3000. The welcome page offers a sample lesson that needs no key, and asks for
a key where the composer will be: paste an OpenRouter key (or choose an Anthropic key under **Other
ways to connect**), press **Connect**, and send a message. That is the whole setup. There is no
`.env` file to write and no build flags to set.

Get a key from [openrouter.ai/keys](https://openrouter.ai/keys) (one key, most models) or
[console.anthropic.com](https://console.anthropic.com) (Claude, direct).

## Quickstart with a local model

With [Ollama](https://ollama.com) already running, do this.

```bash
ollama pull qwen3:8b
bun run dev
```

On the welcome page open **Other ways to connect**, choose **Your own server**, and give it
`http://localhost:11434/v1`. Whatever the server lists at `/models` shows up in the picker under
**Your servers**. Then in **Settings ›
Connections**, under **Your servers**, turn on the capabilities your server actually supports, and
add any model names it does not list.

Capabilities start off and stay off until you enable them. A strict OpenAI-compatible server rejects
an entire request over one field it does not recognise, so Dialogia sends the minimal body until you
say otherwise. You do not have to guess: **Test connection** in the server's settings sends a few
one-token requests, reports which fields the server accepted, and can set the checkboxes from the
answer. If tool calls or search are unavailable you get a visible notice rather than silence.

![Model selection](assets/model-selection.png)

## Deploying your own

```bash
bun run build
```

`dist/` is a plain static site with no server behind it and no keys anywhere near it. Deploy it to
Cloudflare Pages, Netlify, GitHub Pages, or your own nginx. Dialogia is a single-page app (SPA), so
a host has to serve `index.html` for unknown paths. `wrangler.toml` sets that up for Cloudflare.
Anywhere else, point unknown paths at `index.html` yourself.

Every visitor supplies their own key. The first visit is the welcome page, which asks for one,
explains where to get it, and stores it in that browser only. A deployment therefore pays for nothing and can be
shared with anyone by link. On Cloudflare the whole setup is build command `bun run build`, deploy
command `npx wrangler deploy`, and no environment variables; `wrangler.toml` does the rest.

## Configuration

Nothing is required. The variables below change client defaults, must start with `VITE_`, and are
**inlined into the bundle at build time**, so none of them may hold a secret. `.env.example` is the
authoritative list, and `.env.local` is where your copy goes.

| Variable                   | Default | Effect                                                                     |
| -------------------------- | ------- | -------------------------------------------------------------------------- |
| `VITE_OR_ZDR_ONLY_DEFAULT` | `false` | New sessions start with ZDR-only enforcement.                              |
| `VITE_APP_BASE_URL`        | none    | Absolute origin, sent to OpenRouter as the `HTTP-Referer` courtesy header. |
| `VITE_LOG_LEVEL`           | none    | Client log verbosity.                                                      |

There is deliberately **no provider key variable**, client-side or otherwise. Keys are pasted into
the app and live in the browser that pasted them.

![Settings](assets/settings.png)

## Using it

- Pick a model beside the send button (under the title on a phone). The picker searches every model,
  and a model you pick from a search joins your favorites, so it is there next time.
- Enter sends, Shift+Enter adds a newline.
- `Up` in an empty composer opens your last question to edit.
- Desktop shortcuts: `Cmd/Ctrl+K` searches across chats and messages, `Cmd/Ctrl+Shift+O` starts a
  new chat, `Cmd/Ctrl+B` toggles the sidebar, `Cmd/Ctrl+,` opens Settings, and `Esc` stops an active
  reply.
- Attach images (vision models), audio (mp3/wav), PDFs, or plain-text and source-code files. PDF
  and text files are read client-side and sent as text. A small PDF with no extractable text goes
  as a file block instead.
- Set reasoning effort in the composer for thinking models. Expand the Thinking panel per
  message.
- Toggle web search in the composer. With an OpenRouter or Tavily key stored, the same control
  becomes a picker between provider-native and tool-based search.
- The slash commands are `/model <id|name>`, `/search on|off|toggle`,
  `/reasoning none|minimal|low|medium|high|xhigh|max` and `/help`. A model accepts only the
  levels it offers.
- The sidebar's search looks at titles; Enter goes on to what was said in every chat, on a phone too.
- On a phone the chat list, Learn, Memory and Settings sit in a drawer behind the menu button, and the
  model picker opens as a sheet from the bottom.

<img src="assets/phone.png" alt="A chat at phone width" width="390">

### Memory

The model reads your memory with each message, and saves a note when it learns something worth
keeping. Each change shows under the reply that made it, with **Undo** beside it. **Memory**, at the
foot of the sidebar, holds all of it: edit a note, add your own, or forget one, which then waits 30
days before it is gone for good. **Consolidate** asks a model to merge and tidy the notes, and can be
undone too.

Notes are stored in this browser, but what the model reads goes to whichever provider the chat uses.
The bookmark in the composer keeps one chat out, and **Settings › Chat** turns memory off altogether.
On your own server, saving notes needs the **Tools** capability; without it, memory is only read.

![Memory](assets/memory.png)

### Chats from ChatGPT or Claude

Ask either one for a copy of your data. Then in **Settings › Data**, under **Chats from ChatGPT or
Claude**, choose the `.zip` it sends you or the `conversations.json` inside. The file is read in your
browser and the chats land in a folder of their own. Choosing the same file again brings nothing in
twice. Pictures and files stay behind, with a note where each one was.

### Tutor mode

Choose **Learn** beside **Chat** on a new chat, or in the header of one under way, then state a goal
such as "I want to learn Python basics" or "teach me linear algebra fundamentals". The tutor generates
a structured plan with prerequisites and objectives. The objectives are a checklist the app keeps:
a line is ticked once you have got it right twice on your own, in chat or in a short quiz, and the
list decides what the tutor asks next. When a topic's lines are done, the tutor closes it and asks
whether to go on or practise more.

Progress shows in the header and in the **Learning Hub**, where each line opens to show your own answers
behind it, and can be corrected if it is wrong. You can edit the plan or move between topics yourself.
Topics you studied a while ago come back as a short refresher.

![Tutor mode](assets/tutor.png)

It works best on focused, skill-shaped goals and needs a reasonably capable model that can use tools.
Your answers are marked by a model, which can be mistaken, rather than by formal assessment.

Tutor mode is a self-contained module under `src/modules/tutor`. A fork that does not want it can
delete that directory and its entry in `src/lib/modules.ts`, and the rest of the app compiles and
runs unchanged.

## Development

```bash
bun install
bun run dev          # http://localhost:3000
bun run build        # static build into dist/
bun start            # preview a production build
scripts/ci.sh        # hygiene + types + tests + format + lint
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for conventions and [ARCHITECTURE.md](ARCHITECTURE.md) for
how the app is put together.

Built with Vite, React 18, Zustand, Dexie and Tailwind v4. Bun is the package
manager and script runner.

## License

MIT. See [LICENSE](LICENSE).
