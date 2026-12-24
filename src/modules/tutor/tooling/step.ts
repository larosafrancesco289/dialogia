#!/usr/bin/env tsx
// `bun run tutor:step`: one learner move in a saved tutor chat. See USAGE.

import { parseArgs } from '@/lib/cli/args';
import { DEFAULT_TUTOR_MODEL_ID } from '@/lib/constants';
import { playMove } from '@/modules/tutor/tooling/moves';
import { SIM_PROVIDERS, type SimProvider } from '@/modules/tutor/tooling/providers';
import { StepRun, type SpendingStop } from '@/modules/tutor/tooling/stepwise';

const USAGE = `Usage: bun run tutor:step -- <move> --run <folder> [arguments]

Plays a tutor chat one learner move at a time. The tutor runs through the app's own
pipeline on a real model; the chat is saved in the folder between moves.

Start:
  new --run <folder> [--provider anthropic|openrouter] [--tutor-model <id>]
      [--lang en|it|fr|es|de|pt-BR|el] [--persona <id>]
      [--plan-editable=false] [--model-visible=false] [--model-editable=false]
      [--budget <usd> --budget-root <folder>]
      A budget refuses new tutor turns, in every session started with it, once the
      sessions saved anywhere under the folder have together cost that much.

Moves (each prints what the learner sees next):
  say "<message>"              Type a message
  answer B A C                 Answer the open quiz or diagnostic, one letter per question
  intake 1:A 2:B,C             Answer the open intake card
  approve | decline "<why>"    Answer a plan proposal
  go-on | more-practice        Choose at a chapter break
  known <topic#>               "I know this" in the Learning Hub
  reopen <topic#>              Reopen a finished topic
  known-line <topic#> <line#>  "I know this" on a line of a topic's checklist
  not-sure <topic#> <line#>    "Not sure about this one" on a line the checklist ticked
  cleared <topic#> <idea#>     "I've got this now" on an open idea (misconception)
  review                       "Review now" in the Learning Hub, when topics are due
  wait <days>                  Come back that many days later (the saved chat moves into the past)
  view                         Show the screen again without moving

End:
  finish                       Write transcript.json and report.txt with the protocol checks

The key comes from ANTHROPIC_API_KEY or OPENROUTER_API_KEY (environment, .env.local,
.env or --env-file); ANTHROPIC_WORKSPACE_ID is sent when set.`;

function positional(argv: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      if (!token.includes('=') && argv[i + 1] && !argv[i + 1].startsWith('--')) i += 1;
      continue;
    }
    out.push(token);
  }
  return out;
}

function spendingStop(usd: unknown, root: unknown): SpendingStop | undefined {
  if (usd === undefined && root === undefined) return undefined;
  const amount = Number(usd);
  if (typeof usd !== 'string' || !(amount > 0) || typeof root !== 'string') {
    throw new Error('A spending stop needs both --budget <usd> and --budget-root <folder>.');
  }
  return { usd: amount, root };
}

const flag = (value: string | boolean | undefined) =>
  value === undefined ? undefined : !['false', '0', 'no', 'off'].includes(String(value));

async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv);
  const [move, ...rest] = positional(argv);
  if (args.help || !move) {
    console.log(USAGE);
    return move ? 0 : 1;
  }
  const dir = typeof args.run === 'string' ? args.run : undefined;
  if (!dir) throw new Error('Every move needs --run <folder>.');
  const envFile = typeof args['env-file'] === 'string' ? args['env-file'] : undefined;
  const deps = envFile ? { envFile } : {};

  if (move === 'new') {
    const provider = (
      typeof args.provider === 'string' ? args.provider : 'anthropic'
    ) as SimProvider;
    if (!SIM_PROVIDERS.includes(provider)) throw new Error(`Unknown --provider "${provider}".`);
    const budget = spendingStop(args.budget, args['budget-root']);
    const run = await StepRun.create(
      dir,
      {
        provider,
        tutorModel:
          typeof args['tutor-model'] === 'string' ? args['tutor-model'] : DEFAULT_TUTOR_MODEL_ID,
        flags: {
          planEditable: flag(args['plan-editable']),
          learnerModelVisible: flag(args['model-visible']),
          learnerModelEditable: flag(args['model-editable']),
        },
        ...(typeof args.lang === 'string' ? { lang: args.lang } : {}),
        ...(typeof args.persona === 'string' ? { persona: args.persona } : {}),
        ...(budget ? { budget } : {}),
      },
      deps,
    );
    console.log(run.screen());
    return 0;
  }

  const run = await StepRun.open(dir, deps);
  if (move !== 'finish') {
    console.log(await playMove(run, move, rest));
    return 0;
  }
  const { checks } = await run.finish();
  const failed = checks.filter((c) => !c.ok);
  for (const check of checks) {
    console.log(`${check.ok ? (check.skipped ? '–' : '✓') : '✗'} ${check.id}: ${check.summary}`);
  }
  console.log(
    `\nTutor spend $${run.meta.cost.toFixed(4)}. Wrote ${dir}/transcript.json and ${dir}/report.txt.`,
  );
  return failed.length ? 1 : 0;
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  },
);
