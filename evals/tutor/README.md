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

## Coming back after a break

Spaced review is only visible across days, so a learner can leave and return: `wait <days>` moves
the saved chat that far into the past, and the next move runs at today's clock. Tell the learner
in its brief when to take the break; `LEARNER.md` says how its hidden knowledge fades meanwhile,
and the judge scores the return (`review`) only in sessions that had one (`transcript.json` →
`waits`).
