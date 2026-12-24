#!/usr/bin/env tsx
// `bun run tutor:mark`: the answer marker over answers from saved lessons that were marked beforehand.

import fs from 'node:fs/promises';
import path from 'node:path';
import { getChatCompletion } from '@/lib/agent/pipelineClient';
import type { Usage } from '@/lib/api/normalizers';
import { parseArgs } from '@/lib/cli/args';
import { computeCost } from '@/lib/cost';
import { ReasoningEffortEnum, type ReasoningEffort } from '@/lib/types/enums';
import { markerMessages, parseMark, type Mark } from '@/modules/tutor/agent/marker';
import { scoreMarks, type MarkedCase, type MarkerCase } from '@/modules/tutor/tooling/markScore';
import {
  connectProvider,
  SIM_PROVIDERS,
  type SimProvider,
} from '@/modules/tutor/tooling/providers';

const CASES = path.join('evals', 'tutor', 'marker', 'cases.jsonl');
const AT_ONCE = 4;

const USAGE = `Usage: bun run tutor:mark -- --run <folder> --budget <usd> [--efforts high]
         [--model claude-haiku-5-5] [--provider anthropic|openrouter] [--cases <file>] [--limit <n>]
         [--env-file <path>]

Marks the answers in ${CASES} with the tutor's answer marker, once at each effort
(several as low,high), and compares each mark with the one given beforehand. Writes
marks-<effort>.jsonl and report.txt into the folder. No answer is started once --budget is spent.`;

async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv);
  const budget = Number(args.budget);
  if (args.help || typeof args.run !== 'string' || !(budget > 0)) {
    console.log(USAGE);
    return args.help ? 0 : 1;
  }
  const folder = args.run;
  const text = (name: string, otherwise: string) =>
    typeof args[name] === 'string' ? (args[name] as string) : otherwise;
  const provider = text('provider', 'anthropic') as SimProvider;
  if (!SIM_PROVIDERS.includes(provider)) {
    throw new Error(`--provider is one of ${SIM_PROVIDERS.join(', ')}.`);
  }
  const efforts = text('efforts', 'high').split(',') as ReasoningEffort[];
  const unknown = efforts.find((effort) => !Object.values(ReasoningEffortEnum).includes(effort));
  if (unknown) throw new Error(`"${unknown}" is not an effort.`);
  const cases = (await fs.readFile(text('cases', CASES), 'utf8'))
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as MarkerCase)
    .slice(0, Number(args.limit ?? Infinity));

  const envFile = typeof args['env-file'] === 'string' ? args['env-file'] : undefined;
  const connection = await connectProvider(provider, envFile ? { envFile } : {});
  const [model] = await connection.describe([text('model', 'claude-haiku-5-5')]);
  if (!model.pricing) throw new Error(`No price is known for ${model.id}.`);
  const complete = getChatCompletion();
  await fs.mkdir(folder, { recursive: true });

  let spent = 0;
  const markOne = async (one: MarkerCase, effort: ReasoningEffort): Promise<MarkedCase> => {
    const started = Date.now();
    let reply = '';
    let mark: Mark | undefined;
    let cost = 0;
    let error: string | undefined;
    try {
      const response = await complete({
        auth: connection.auth,
        model: model.id,
        messages: markerMessages(one),
        reasoningEffort: effort,
        maxTokens: 6000,
      });
      const content = response.choices?.[0]?.message?.content;
      reply = Array.isArray(content)
        ? content.map((block) => ('text' in block ? String(block.text ?? '') : '')).join('')
        : (content ?? '');
      cost = computeCost({ model, usage: response.usage as Usage | undefined }).total ?? 0;
      mark = parseMark(reply, one.lines);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    }
    spent += cost;
    return {
      id: one.id,
      ...(mark ? { mark } : {}),
      reply,
      cost,
      ms: Date.now() - started,
      ...(error ? { error } : {}),
    };
  };

  const report: string[] = [`${model.id}, ${cases.length} answers`];
  for (const effort of efforts) {
    const marked: MarkedCase[] = [];
    let next = 0;
    const work = async () => {
      while (next < cases.length && spent < budget) {
        const at = next;
        next += 1;
        marked[at] = await markOne(cases[at], effort);
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    const done = marked.filter(Boolean);
    await fs.writeFile(
      path.join(folder, `marks-${effort}.jsonl`),
      `${done.map((one) => JSON.stringify(one)).join('\n')}\n`,
    );
    report.push('', `Effort ${effort}`, ...scoreMarks(cases, done));
  }
  report.push('', `Spent $${spent.toFixed(4)} of $${budget}.`);
  await fs.writeFile(path.join(folder, 'report.txt'), `${report.join('\n')}\n`);
  console.log(report.join('\n'));
  return 0;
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
