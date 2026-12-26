# Tutor evaluations

Simulated learners play the real tutor, one move at a time, and judges score the sessions.
Nothing here needs real users. The tutor runs through the app's own pipeline on a real model
(`bun run tutor:step`), which is the only part billed to an API key: about 47 cents a session on
Claude Sonnet 5.6, the default with an Anthropic key, and 2 cents on Claude Haiku 5.5
(`--tutor-model claude-haiku-5-5`), which the batches up to December 2026 used. The learners and the judges are Claude Code subagents.

## The pieces

| File                  | What it is                                                                |
| --------------------- | ------------------------------------------------------------------------- |
| `personas/*.md`       | Who the learner is, what they truly know, which wrong ideas they hold.    |
| `LEARNER.md`          | How a subagent plays a persona: the moves, the dice, the hidden state.    |
| `learners.json`       | How each persona differs as a modelled learner (`--learner 2`, below).    |
| `JUDGE.md`            | How a subagent scores a finished session, and the shape of `judge.json`.  |
| `trends.jsonl`        | One line per judged session, appended by `bun run tutor:evals summarize`. |
| `runs/` (git-ignored) | Each session's folder: the saved chat, transcript, report, truth, judge.  |

A session folder ends up holding:

- `session.json`: the saved chat, written by the stepper after every move.
- `learner/truth.jsonl`: the learner's hidden knowledge after every tutor turn. The tutor never
  sees it.
- `transcript.json` and `report.txt`: written by `finish`, with the protocol checks.
- `judge.json`: the judge's scores.

## Running a batch (from Claude Code)

1. **Key.** Put `ANTHROPIC_API_KEY` (and `ANTHROPIC_WORKSPACE_ID` if the key is
   workspace-scoped) in `.env.local`. `--provider openrouter` with `OPENROUTER_API_KEY` serves
   Haiku 5.5 unless `--tutor-model` says otherwise.
2. **Learners.** For each persona, start one subagent (Sonnet is enough) with `LEARNER.md`, the
   persona file and its own run folder: `evals/tutor/runs/<batch>/<persona>`. They run in
   parallel, since each session has its own folder and its own process per move.
3. **Judges.** For each finished session, start a fresh subagent (Opus) with `JUDGE.md` and the
   session folder. A judge never played the session it scores.
4. **Summarise.** `bun run tutor:evals -- summarize evals/tutor/runs/<batch>` prints the table and
   appends to `trends.jsonl`, keyed by the tutor's prompt hash, model and persona.

Compare a prompt or engine change by running the same personas before and after: the prompt hash
changes with any edit to the system prompt or a tool definition, so each series stays separate.
Single sessions are noisy; compare medians over two or three sessions per persona.

## A spending stop

`new --budget <usd> --budget-root <folder>` makes a session refuse new tutor turns once all the
sessions saved under that folder have together cost that much. Give every session of a comparison
the same folder and amount. Turns already running still finish, so each session playing at that
moment can go one turn past it. It counts what the app's price table says, leaves out turns that
failed, and refuses to run a model that has no price there.

## Learners on the API key

`bun run tutor:play -- --run <folder>` plays a session made with `tutor:step new` to its end, with a
model on the same key as the learner (Claude Sonnet 5.6 unless `--learner-model` says otherwise)
instead of a subagent. With a tutor on OpenRouter, `--learner-provider anthropic` keeps the learner on
the Claude API. It gets the same `LEARNER.md` and persona file, its dice are rolled for it,
and it keeps the same `learner/truth.jsonl`. What it costs is kept apart (`learnerCost` in
`session.json`) and counts towards a spending stop. Don't mix the two kinds of learner in one
comparison. It stops after two tutor turns that failed or were blank, and exits 1 when any turn failed,
was blank or seems to have lost its reply.

## Modelled learners

The learner above grades itself: the model that plays Maya also decides what Maya learned, and whether
to obey its dice. Models are poor at both. They drop a wrong idea as soon as anything is called wrong
([arXiv 2605.12748](https://arxiv.org/abs/2605.12748)) and answer right too often
([arXiv 2601.04025](https://arxiv.org/abs/2601.04025)), which flatters any tutor that is pleasant.

`bun run tutor:play -- --run <folder> --learner 2` takes that decision away from the model:

1. A **reader** records what the tutor's turn did: which skills it explained, which wrong ideas it
   challenged, what it asks now. It never sees what the learner knows.
2. `tooling/knowledge.ts` decides, by fixed rules and seeded dice, what was learned and how each
   question goes: right, wrong, wrong because of an idea, "I don't know", or "just tell me".
3. A **voice** puts that into the persona's words, without being told its skills or wrong ideas
   beyond the turn's brief. A typed answer is checked against the brief and redone once if it strays.

The rules are few. Answering and then learning why teaches most, reading teaches little, and being
handed the answer teaches nothing. An answer just shown carries the next one and then fades, so a
right answer straight after an explanation proves little. A wrong idea survives being told it is
wrong: it takes a challenge, then two unaided right answers. Cutting a task into many small questions
adds little, and the same question again teaches nothing
once its answer was seen. Bored learners leave.

`learner/outcome.json` holds the result: `gain`, the mean change in the chance of a right answer over
all the persona's skills, and `gainWeekLater`, what is left after seven days. Prefer the second.
`goalGain` and `goalGainWeekLater` say the same of the one skill the persona came for (`goal` in
`learners.json`): a lesson can gain on much and never reach it. It also says how far to trust the session: `redone` messages were sent back once for straying from the
brief, `slips` out of `checked` typed answers strayed even so, and `offList` questions tested none of
the persona's skills (they are answered at its average ability and count towards no gain). `learner/moves.jsonl` has every
reading and brief. `truth.jsonl` keeps its shape, so judges work as before, and `summarize` adds the gains.

What it is not: the sizes in `RATES` are judgements put in a sensible order, not fitted to real
students, so read a gain as "more or less than the other tutor", never as points a person would gain.
The reader is a model and can be wrong, or talked round by a tutor trained against it.

Without `--learner 2` the first kind plays, unchanged. Results of the two kinds don't compare.

## Comparing two models

`new --tutor-model claude-sonnet-5-6` picks the model; its effort is the one the app would use when
the learner chose none, and each reply in `session.json` records it (`genSettings`). Run both models
from the same commit, at the same time, with the same learner and judge models. Create the sessions
yourself, so that learners start with `view` and don't learn which model they have, and give judges
a copy of the session folder with the model's name and cost removed.

## What a model knows

`bun run tutor:recall -- --run evals/tutor/runs/<name> --budget 1` puts the same factual questions to
several models outside a lesson, at the effort the tutor would use, and counts wrong answers apart
from "I don't know": a falsehood stated plainly is the harm. The questions come from public sets with
checked answers: rare names, dates and figures (SimpleQA Verified), common ones (TriviaQA), school and
university subjects (MMLU-Redux) and exams in six of the app's languages (INCLUDE). They are fetched
into the run's folder and not committed. A script scores what it can match; GPT Luna, which is not
under test, reads the rest.

## Marking answers

`bun run tutor:mark -- --run evals/tutor/runs/<name> --budget 0.25 --efforts low,high` runs the answer
marker (`agent/marker.ts`) over `marker/cases.jsonl`: 100 answers from simulated lessons of 24 December
2026, each marked by a Claude model reading it before the marker saw any of them. `truth.results`
lists every result that reading would accept, and `helped` is null where it is arguable. The report counts
apart the mistakes that matter most: ticks a learner did not earn.

Three of the cases, first marked `none`, became `unsure` when the marker learned to tell "I don't know" from
small talk, after the first lessons on the checklist.

First run, Haiku 5.5, 24 December 2026, $0.08 for both efforts:

| Effort | Agrees with a result the reading accepts | With its first choice | Ticks not earned | Own answers missed | Median wait |
| ------ | ---------------------------------------- | --------------------- | ---------------- | ------------------ | ----------- |
| low    | 98 of 100                                | 92                    | 1                | 0                  | 3.3 s       |
| high   | 98 of 100                                | 94                    | 0                | 1                  | 4.3 s       |

The two efforts cost about the same, so `high` is the default.

## Running on GitHub

The same tests run without anyone's computer: `.github/workflows/paid-tests.yml`, on the keys in the
repository's Actions secrets (`ANTHROPIC_API_KEY`, and `OPENROUTER_API_KEY` if there is one). Only
someone who can write to the repository can start it, and its logs are public.

```bash
R=repos/larosafrancesco289/dialogia
gh api -X POST $R/actions/workflows/paid-tests.yml/dispatches -f ref=main \
  -f 'inputs[test]=lessons' -f 'inputs[budget]=1' -f 'inputs[personas]=mixer-physics,misconception-bayes' \
  -f 'inputs[model]=claude-haiku-5-5' -f 'inputs[note]=before'
gh api "$R/actions/workflows/paid-tests.yml/runs?per_page=5" \
  --jq '.workflow_runs[] | [.id, .display_title, .status, .conclusion] | @tsv'
gh api $R/actions/runs/<run>/jobs --jq '.jobs[0].id'
gh api $R/actions/jobs/<job>/logs > run.log
scripts/paid-tests.sh unpack run.log evals/tutor/runs/<name>
```

`ref` can be any branch that has the workflow, so a change to the tutor can be tested before it is
merged. `test` is one of:

- `key`: free. Asks each provider whether it accepts the key.
- `providers`: `smoke:providers`, a fraction of a cent.
- `lessons`: a session for each of `personas` (or `all`), `repeats` times, played by a modelled learner
  unless `learner` is `1`. The tutor and the learner both use the Claude API.
- `mark` and `recall`: as above. Without an OpenRouter key, recall compares Haiku and Sonnet, and
  Claude Opus reads the answers.

The last three need a `budget`, at most $5: it is the spending stop described above, so what is under
way when it is reached still finishes. The summary is near the end of the log, before the files. A
session unpacked from it is a normal session folder, ready for a judge.

## Coming back after a break

Spaced review is only visible across days, so a learner can leave and return: `wait <days>` moves
the saved chat that far into the past, and the next move runs at today's clock. Tell the learner
in its brief when to take the break; `LEARNER.md` says how its hidden knowledge fades meanwhile,
and the judge scores the return (`review`) only in sessions that had one (`transcript.json` →
`waits`).
