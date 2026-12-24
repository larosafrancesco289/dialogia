#!/usr/bin/env tsx
// `bun run tutor:play`: a saved tutor chat played to its end by a model on the API key.

import fs from 'node:fs/promises';
import path from 'node:path';
import { applyCacheBreakpoints } from '@/lib/agent/cache';
import { getChatCompletion } from '@/lib/agent/pipelineClient';
import type { Usage } from '@/lib/api/normalizers';
import { parseArgs } from '@/lib/cli/args';
import { computeCost } from '@/lib/cost';
import { playLearner, type LearnerLLM } from '@/modules/tutor/tooling/learner';
import { parsePersona, traitsFor } from '@/modules/tutor/tooling/knowledge';
import { MODELLED_LEARNER, playModelledLearner } from '@/modules/tutor/tooling/modelled';
import {
  connectProvider,
  SIM_PROVIDERS,
  type SimProvider,
} from '@/modules/tutor/tooling/providers';
import { StepRun } from '@/modules/tutor/tooling/stepwise';

const DEFAULT_LEARNER_MODEL = 'claude-sonnet-5-6';
const EVALS = path.join('evals', 'tutor');

const USAGE = `Usage: bun run tutor:play -- --run <folder> [--learner-model <id>]
         [--learner-provider anthropic|openrouter] [--env-file <path>]
         [--learner 1|2] [--reader-model <id>] [--seed <n>]

Plays a session made with \`tutor:step new --persona <id>\` to its end. The learner is a model
(default ${DEFAULT_LEARNER_MODEL}, at low effort) on the tutor's provider and key, or on
--learner-provider's, given LEARNER.md and the persona's file. --learner 2 plays a modelled learner
instead: the program keeps what it knows, --reader-model (the learner's unless given) reads the
tutor's turns, --seed repeats its dice, and learner/outcome.json says what it learned. Exits 1 when a
tutor turn failed, was blank or seems to have lost its reply. Writes learner/truth.jsonl,
transcript.json and report.txt.`;

async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv);
  if (args.help || typeof args.run !== 'string') {
    console.log(USAGE);
    return args.help ? 0 : 1;
  }
  const envFile = typeof args['env-file'] === 'string' ? args['env-file'] : undefined;
  const deps = envFile ? { envFile } : {};
  const run = await StepRun.open(args.run, deps);
  if (!run.meta.persona) throw new Error('This session has no persona to play.');
  if (run.started) throw new Error('This session has already started.');

  const kind = Number(args.learner ?? 1);
  if (kind !== 1 && kind !== MODELLED_LEARNER) throw new Error('--learner is 1 or 2.');
  const seed = Number(args.seed ?? Math.floor(Math.random() * 1e9));
  if (!Number.isInteger(seed)) throw new Error('--seed is a whole number.');

  const guide = await fs.readFile(path.join(EVALS, 'LEARNER.md'), 'utf8');
  const persona = await fs.readFile(path.join(EVALS, 'personas', `${run.meta.persona}.md`), 'utf8');
  const maxMoves = Number(/\*\*moves:\*\*\s*(\d+)/.exec(persona)?.[1] ?? 16);

  const provider = (args['learner-provider'] ?? run.meta.provider) as SimProvider;
  if (!SIM_PROVIDERS.includes(provider)) {
    throw new Error(`--learner-provider is one of ${SIM_PROVIDERS.join(', ')}.`);
  }
  const connection = await connectProvider(provider, deps);
  const wanted =
    typeof args['learner-model'] === 'string' ? args['learner-model'] : DEFAULT_LEARNER_MODEL;
  const readerModel = typeof args['reader-model'] === 'string' ? args['reader-model'] : wanted;
  const complete = getChatCompletion();

  const speaker = async (id: string, cached: boolean): Promise<LearnerLLM> => {
    const [model] = await connection.describe([id]);
    if (!model.pricing) throw new Error(`No price is known for the learner's model, ${model.id}.`);
    return async (messages) => {
      const response = await complete({
        auth: connection.auth,
        model: model.id,
        messages: cached ? applyCacheBreakpoints(messages) : messages,
        reasoningEffort: 'low',
        maxTokens: 8000,
      });
      const content = response.choices?.[0]?.message?.content;
      const text = Array.isArray(content)
        ? content.map((b) => ('text' in b ? String(b.text ?? '') : '')).join('')
        : (content ?? '');
      const usage = response.usage as Usage | undefined;
      return { text, cost: computeCost({ model, usage }).total ?? 0 };
    };
  };
  const log = (line: string) => console.log(line);
  const play = async (): Promise<string> => {
    if (kind === 1) {
      // Every move sends the whole session again; unmarked, OpenRouter bills it in full.
      return playLearner({ run, guide, persona, maxMoves, log, llm: await speaker(wanted, true) });
    }
    const traits = await fs.readFile(path.join(EVALS, 'learners.json'), 'utf8');
    run.meta.learner = MODELLED_LEARNER;
    return playModelledLearner({
      run,
      persona: parsePersona(persona),
      traits: traitsFor(traits, run.meta.persona ?? ''),
      maxMoves,
      seed,
      log,
      voice: await speaker(wanted, false),
      reader: await speaker(readerModel, false),
    });
  };

  let unanswered = false;
  try {
    const ended = await play();
    console.log(`Ended: ${ended}.`);
  } finally {
    // Whatever was played is written up, a session that hit a spending stop included.
    const { checks } = await run.finish();
    unanswered = checks.some((c) => c.id === 'every_turn_answered' && !c.ok);
    for (const check of checks.filter((c) => !c.ok)) {
      console.log(`✗ ${check.id}: ${check.problems.join('; ')}`);
    }
    const { cost, learnerCost = 0 } = run.meta;
    console.log(`Tutor $${cost.toFixed(4)}, learner $${learnerCost.toFixed(4)}.`);
  }
  return run.failedTurns > 0 || unanswered ? 1 : 0;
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
