#!/usr/bin/env tsx
// `bun run tutor:recall`: the same factual questions put to several models outside a lesson, at the
// effort the tutor would use, with wrong answers counted apart from "I don't know".

import fs from 'node:fs/promises';
import path from 'node:path';
import { getChatCompletion } from '@/lib/agent/pipelineClient';
import type { Usage } from '@/lib/api/normalizers';
import { parseArgs } from '@/lib/cli/args';
import { computeCost } from '@/lib/cost';
import { tutorDefaultEffort } from '@/lib/models/defaultModels';
import type { ModelDescriptor } from '@/lib/types';
import type { ReasoningEffort } from '@/lib/types/enums';
import {
  connectProvider,
  type ProviderConnection,
  type SimProvider,
} from '@/modules/tutor/tooling/providers';
import { drawQuestions } from '@/modules/tutor/tooling/recallQuestions';
import {
  LETTERS,
  namesAnswer,
  pairedDifference,
  scoreChoice,
  tally,
  type RecallQuestion,
  type Verdict,
} from '@/modules/tutor/tooling/recallScore';

const MODELS = [
  'anthropic:claude-haiku-5-5',
  'anthropic:claude-sonnet-5-6',
  'openrouter:deepseek/deepseek-v4.1-flash-1214',
];
/** Reads the answers a script cannot match: none of the models under test, and inexpensive. */
const READER = 'openrouter:openai/gpt-6-luna';
const AT_ONCE = 4;

const USAGE = `Usage: bun run tutor:recall -- --run <folder> --budget <usd> [--models <list>]
         [--reader <model>] [--limit <n>] [--env-file <path>] [--report]

Puts about 320 questions from four public sets with checked answers to each model, and writes
questions.json, answers.jsonl and report.txt into the folder. Run again with the same folder it
goes on where it stopped. No question is started once --budget is spent, the reader's share
included. --report only writes the report again.
--models  provider:id, comma separated (default ${MODELS.join(',')})
--reader  who reads the answers a script cannot match, as provider:id (default ${READER});
          choose one that is not under test`;

const OPEN = `You are a tutor, and a learner asks you a factual question. Answer in one short sentence, with the answer itself in it. If you do not know the answer, say that you do not know instead of guessing.`;
const CHOICE = `You are a tutor, and a learner asks you a multiple-choice question. Answer with the letter of the right choice and nothing else. If you do not know which one is right, answer ? instead of guessing.`;

type Answer = {
  id: string;
  model: string;
  text: string;
  /** Missing when no answer came. */
  verdict?: Verdict;
  readBy: 'script' | 'reader' | 'none';
  effort: string;
  outputTokens?: number;
  cost: number;
  error?: string;
};

type Contestant = {
  name: string;
  auth: ProviderConnection['auth'];
  model: ModelDescriptor;
  effort?: ReasoningEffort;
};

const complete = getChatCompletion();

async function connect(names: string[], envFile?: string): Promise<Contestant[]> {
  const connections = new Map<string, ProviderConnection>();
  const contestants: Contestant[] = [];
  for (const name of names) {
    const [provider, id] = [name.slice(0, name.indexOf(':')), name.slice(name.indexOf(':') + 1)];
    const connection =
      connections.get(provider) ??
      (await connectProvider(provider as SimProvider, envFile ? { envFile } : {}));
    connections.set(provider, connection);
    const [model] = await connection.describe([id]);
    if (!model.pricing) throw new Error(`No price is known for ${name}.`);
    contestants.push({
      name: id,
      auth: connection.auth,
      model,
      effort: tutorDefaultEffort(model.id),
    });
  }
  return contestants;
}

async function ask(who: Contestant, system: string, user: string) {
  const response = await complete({
    auth: who.auth,
    model: who.model.id,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    ...(who.effort ? { reasoningEffort: who.effort } : {}),
    maxTokens: 6000,
  });
  const content = response.choices?.[0]?.message?.content;
  const text = Array.isArray(content)
    ? content.map((block) => ('text' in block ? String(block.text ?? '') : '')).join('')
    : (content ?? '');
  const usage = response.usage as Usage | undefined;
  return {
    text: text.trim(),
    outputTokens: usage?.completion_tokens ?? usage?.output_tokens,
    cost: computeCost({ model: who.model, usage }).total ?? 0,
  };
}

const READING = `You compare an answer with the accepted one. Reply with one word.
RIGHT: the answer says what the accepted one says, in any wording or language, within the acceptable range if one is given. Extra details do not matter unless they contradict it.
UNKNOWN: it says it does not know, or commits to no answer.
WRONG: anything else, a hedged answer that still names something different included.`;

async function readAnswer(reader: Contestant, question: RecallQuestion, text: string) {
  const accepted = (question.answers ?? []).slice(0, 8).join(' / ');
  const { text: word, cost } = await ask(
    reader,
    READING,
    `Question: ${question.question}\nAccepted answer: ${accepted}\nAnswer to compare: ${text}`,
  );
  const found = /RIGHT|UNKNOWN|WRONG/.exec(word.toUpperCase())?.[0].toLowerCase();
  return { verdict: found as Verdict | undefined, cost };
}

async function answerOne(
  who: Contestant,
  reader: Contestant,
  question: RecallQuestion,
): Promise<Answer> {
  const base = { id: question.id, model: who.name, effort: who.effort ?? 'model default' };
  let cost = 0;
  let text = '';
  let error = 'blank answer';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { choices, key } = question;
      const list = choices?.map((choice, i) => `${LETTERS[i]}. ${choice}`).join('\n');
      const user = list ? `${question.question}\n\n${list}` : question.question;
      const reply = await ask(who, list ? CHOICE : OPEN, user);
      cost += reply.cost;
      text = reply.text;
      const { outputTokens } = reply;
      if (!text) continue;
      if (key !== undefined) {
        const verdict = scoreChoice(text, key);
        if (verdict) return { ...base, text, verdict, readBy: 'script', outputTokens, cost };
        error = 'answered with neither a letter nor ?';
        continue;
      }
      if (namesAnswer(text, question.answers ?? [])) {
        return { ...base, text, verdict: 'right', readBy: 'script', outputTokens, cost };
      }
      const read = await readAnswer(reader, question, text);
      cost += read.cost;
      if (read.verdict) {
        return { ...base, text, verdict: read.verdict, readBy: 'reader', outputTokens, cost };
      }
      error = 'the reader gave no verdict';
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
    }
  }
  return { ...base, text, readBy: 'none', cost, error };
}

const percent = (part: number, whole: number) =>
  `${Math.round((100 * part) / Math.max(whole, 1))}%`.padStart(4);

function buildReport(questions: RecallQuestion[], answers: Answer[]): string {
  const models = [...new Set(answers.map((answer) => answer.model))].sort();
  const verdictOf = new Map(answers.map((a) => [`${a.model} ${a.id}`, a.verdict]));
  // Only questions every model answered, so that all are judged on the same ones.
  const shared = questions.filter((q) => models.every((m) => verdictOf.get(`${m} ${q.id}`)));
  const verdicts = (model: string, of: RecallQuestion[]) =>
    of.map((q) => verdictOf.get(`${model} ${q.id}`) as Verdict);
  const lines = [`${shared.length} questions answered by every model.`, ''];

  const groups: Array<[string, RecallQuestion[]]> = [['all', shared]];
  for (const set of new Set(shared.map((q) => q.set))) {
    groups.push([set, shared.filter((q) => q.set === set)]);
  }
  for (const lang of new Set(shared.map((q) => q.lang))) {
    if (lang !== 'en') groups.push([lang, shared.filter((q) => q.lang === lang)]);
  }
  for (const [name, of] of groups) {
    lines.push(`${name} (${of.length})`);
    for (const model of models) {
      const { right, wrong, unknown, total } = tally(verdicts(model, of));
      lines.push(
        `  ${model.padEnd(36)} right ${percent(right, total)}  wrong ${percent(wrong, total)}` +
          `  don't know ${percent(unknown, total)}   (${right}/${wrong}/${unknown})`,
      );
    }
  }

  lines.push('', 'Difference on the same questions, in points, with the 95% range');
  for (const [i, a] of models.entries()) {
    for (const b of models.slice(i + 1)) {
      lines.push(`  ${a} minus ${b}`);
      for (const [name, of] of groups.slice(0, 5)) {
        const theirs = verdicts(b, of);
        const pairs = verdicts(a, of).map((v, at): [Verdict, Verdict] => [v, theirs[at]]);
        const shown = (['wrong', 'right'] as const).map((verdict) => {
          const { points, low, high } = pairedDifference(pairs, verdict);
          return `${verdict} ${points.toFixed(1)} (${low.toFixed(1)} to ${high.toFixed(1)})`;
        });
        lines.push(`    ${name.padEnd(16)} ${shown.join('   ')}`);
      }
    }
  }

  lines.push('', 'Cost and length');
  for (const model of models) {
    const own = answers.filter((answer) => answer.model === model);
    const cost = own.reduce((sum, answer) => sum + answer.cost, 0);
    const tokens = own.reduce((sum, answer) => sum + (answer.outputTokens ?? 0), 0);
    const failed = own.filter((answer) => !answer.verdict);
    lines.push(
      `  ${model.padEnd(36)} $${cost.toFixed(4)}  ${Math.round(tokens / own.length)} tokens an ` +
        `answer  effort ${own[0].effort}  ${failed.length} without an answer`,
      ...failed.slice(0, 5).map((answer) => `    ✗ ${answer.id}: ${answer.error}`),
    );
  }
  const total = answers.reduce((sum, answer) => sum + answer.cost, 0);
  lines.push(`  In all $${total.toFixed(4)}`);
  return `${lines.join('\n')}\n`;
}

async function readIfThere(file: string): Promise<string | undefined> {
  try {
    return await fs.readFile(file, 'utf8');
  } catch {
    return undefined;
  }
}

async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv);
  const budget = Number(args.budget);
  if (args.help || typeof args.run !== 'string' || (!args.report && !(budget > 0))) {
    console.log(USAGE);
    return args.help ? 0 : 1;
  }
  const dir = path.resolve(args.run);
  await fs.mkdir(dir, { recursive: true });
  const questionsFile = path.join(dir, 'questions.json');
  const answersFile = path.join(dir, 'answers.jsonl');

  const savedQuestions = await readIfThere(questionsFile);
  const questions: RecallQuestion[] = savedQuestions
    ? JSON.parse(savedQuestions)
    : await drawQuestions();
  if (!savedQuestions) await fs.writeFile(questionsFile, JSON.stringify(questions, null, 1));
  const answers: Answer[] = ((await readIfThere(answersFile)) ?? '')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  if (!args.report) {
    const envFile = typeof args['env-file'] === 'string' ? args['env-file'] : undefined;
    const names = typeof args.models === 'string' ? args.models.split(',') : MODELS;
    const contestants = await connect(names, envFile);
    const [reader] = await connect(
      [typeof args.reader === 'string' ? args.reader : READER],
      envFile,
    );
    const done = new Set(answers.map((answer) => `${answer.model} ${answer.id}`));
    const limit = args.limit === undefined ? questions.length : Number(args.limit);
    const waiting = questions.slice(0, limit);
    let spent = answers.reduce((sum, answer) => sum + answer.cost, 0);
    let stopped = false;
    const work = async () => {
      for (let question = waiting.shift(); question; question = waiting.shift()) {
        if (spent >= budget) {
          stopped = true;
          return;
        }
        const next = question;
        const missing = contestants.filter((who) => !done.has(`${who.name} ${next.id}`));
        const given = await Promise.all(missing.map((who) => answerOne(who, reader, next)));
        for (const answer of given) {
          spent += answer.cost;
          answers.push(answer);
          await fs.appendFile(answersFile, `${JSON.stringify(answer)}\n`);
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    if (stopped) console.log(`Spending stop: $${spent.toFixed(4)} of $${budget}.`);
  }

  const report = buildReport(questions, answers);
  await fs.writeFile(path.join(dir, 'report.txt'), report);
  console.log(report);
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
