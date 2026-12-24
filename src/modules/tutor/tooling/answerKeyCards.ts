// Throwaway test for PR 11: quiz cards from the real tutor, saved for blind key checking.
// npx tsx --import fake-indexeddb/auto <this> --out file.jsonl --env-file path --max-cost 0.95 [--limit n] [--offline]
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { computeCost } from '@/lib/cost';
import type { Usage } from '@/lib/api/normalizers';
import type { PipelineClient } from '@/lib/agent/pipelineClient';
import type { Chat } from '@/lib/types';
import { resolveTutorFlags } from '@/modules/tutor/engine';
import { connectProvider } from '@/modules/tutor/tooling/providers';
import { HeadlessTutorSession } from '@/modules/tutor/tooling/session';
import { tutorPromptHash } from '@/modules/tutor/tooling/stepwise';

const { values: o } = parseArgs({
  options: {
    out: { type: 'string' },
    'env-file': { type: 'string' },
    'max-cost': { type: 'string', default: '0.95' },
    limit: { type: 'string', default: '50' },
    offline: { type: 'boolean', default: false },
  },
});

const TOPICS: [string, string, string][] = [
  [
    'Chemistry',
    'Counting atoms in formulas',
    'Count each kind of atom in formulas with brackets and coefficients',
  ],
  ['Chemistry', 'Balancing equations', 'Find the coefficients of a balanced equation'],
  ['Chemistry', 'Moles and molar mass', 'Convert between mass, moles and particles'],
  ['Chemistry', 'Limiting reagents', 'Find which reactant runs out and how much product forms'],
  ['Chemistry', 'Oxidation numbers', 'Assign oxidation numbers in compounds and ions'],
  ['Calculus', 'The chain rule', 'Differentiate composite functions'],
  ['Calculus', 'Definite integrals', 'Evaluate definite integrals of polynomials'],
  ['Algebra', 'Factoring quadratics', 'Factor quadratics and find their roots'],
  ['Algebra', 'Logarithm rules', 'Simplify and evaluate expressions with logarithms'],
  ['Algebra', 'Systems of equations', 'Solve two linear equations in two unknowns'],
  ['Arithmetic', 'Adding fractions', 'Add and subtract fractions with different denominators'],
  ['Arithmetic', 'Percentages', 'Work out successive percentage changes and reverse percentages'],
  ['Arithmetic', 'Order of operations', 'Evaluate expressions with powers, brackets and negatives'],
  ['Probability', "Bayes' rule", 'Compute a posterior probability from base rates'],
  ['Probability', 'Combinations and permutations', 'Count arrangements and selections'],
  [
    'Statistics',
    'Mean, median and spread',
    'Compute the median, mean and standard deviation of small data sets',
  ],
  ['Physics', 'Constant acceleration', 'Compute distance, speed and time'],
  ['Physics', 'Circuits', 'Find currents and equivalent resistance'],
  ['Python', 'Loops and range', 'Predict what a loop prints'],
  ['Python', 'List slicing', 'Predict the result of slices with negative indexes and steps'],
  ['Python', 'Mutable references', 'Predict what code with shared lists prints'],
  ['Computing', 'Binary and hexadecimal', 'Convert between bases'],
  ['Geometry', 'Triangles', 'Find sides, angles and areas'],
  [
    'Linear algebra',
    'Matrix products and determinants',
    'Multiply small matrices and find determinants',
  ],
  ['Genetics', 'Punnett squares', 'Predict ratios in one- and two-gene crosses'],
];
const ASKS = [
  "I've been practising this. Give me a 5-question quiz on it now, please, with numbers or cases I have to work out.",
  'Another 5-question quiz on the same topic please, a bit harder, all new questions.',
];
const MODEL = 'anthropic/claude-haiku-5.5';

const item = { question: 'q', choices: ['a', 'b'], correct: 0, explanation: 'e' };
const stub = {
  chatCompletion: async () => {
    throw new Error('unused');
  },
  streamChatCompletion: async (params: never) => {
    const p = params as {
      callbacks?: Record<string, (...x: unknown[]) => void>;
      messages: unknown[];
    };
    const calls = [
      {
        id: `c${Math.random()}`,
        type: 'function',
        function: { name: 'give_quiz', arguments: JSON.stringify({ items: [item] }) },
      },
    ];
    p.callbacks?.onToken?.('Here is a quiz.');
    p.callbacks?.onDone?.('Here is a quiz.', {
      toolCalls: calls,
      finishReason: 'tool_calls',
      usage: { prompt_tokens: 100, completion_tokens: 20, cost: 0.001 },
    } as never);
  },
} as unknown as PipelineClient;

function newChat(id: string, modelId: string): Chat {
  const flags = resolveTutorFlags({});
  return {
    id,
    title: 'Quiz test',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    settings: {
      system: '',
      modelId,
      generation: {},
      ui: {
        showThinkingByDefault: false,
        showStats: false,
        showToolCallLog: true,
        showDebugRawJson: false,
      },
      features: {
        search: { enabled: false, provider: 'openrouter' },
        tutor: { enabled: true, defaultModelId: modelId, ...flags },
      },
    },
  } as Chat;
}

async function main() {
  const connection = await connectProvider('anthropic', {
    offline: o.offline,
    ...(o['env-file'] ? { envFile: o['env-file'] } : {}),
  });
  const [model] = await connection.describe([MODEL]);
  const out = o.out!;
  if (fs.existsSync(out)) throw new Error(`${out} exists; choose another file`);
  const hash = tutorPromptHash();
  let spent = 0;
  let next = 0;
  let cards = 0;
  let refusals = 0;
  let stopped = '';
  const total = Number(o.limit);
  const cap = Number(o['max-cost']);

  const session = async (n: number) => {
    const [subject, name, objective] = TOPICS[n % TOPICS.length];
    const chatId = `keys_${n}`;
    const s = new HeadlessTutorSession({
      chat: newChat(chatId, model.id),
      models: [model],
      resolveAuth: () => connection.auth,
      ...(o.offline ? { pipeline: stub } : {}),
    });
    const dispatch = s.store.getState().dispatchTutor;
    await s.store.getState().ensureTutorSession(chatId);
    const plan = await dispatch(
      chatId,
      {
        by: 'tutor',
        type: 'propose_plan',
        goal: `Get good at ${name.toLowerCase()}`,
        subject,
        nodes: [{ id: 'topic', name, objectives: [objective] }],
      } as never,
      { by: 'tutor' } as never,
    );
    if (!plan.ok) throw new Error(plan.error.message);
    const ok = await s.learner({
      type: 'approve_plan',
      proposalId: s.tutor().state.proposal!.proposalId,
    } as never);
    if (!ok.ok) throw new Error(ok.error.message);
    for (const [turn, ask] of ASKS.entries()) {
      if (spent >= cap) {
        stopped = 'cost cap';
        return;
      }
      const started = Date.now();
      const record = await s.runTurn(ask);
      const usage = record.assistant.usage as Usage | undefined;
      const cost = computeCost({ model, usage }).total;
      if (cost === undefined && !o.offline)
        stopped = 'no price for this model, so spend is unknown';
      spent += cost ?? 0;
      const quiz = record.events.find((e) => e.type === 'quiz_given');
      if (quiz) cards += 1;
      if (record.assistant.finishReason === 'content_filter') refusals += 1;
      fs.appendFileSync(
        out,
        JSON.stringify({
          hash,
          model: model.id,
          n,
          turn,
          topic: name,
          ms: Date.now() - started,
          cost,
          usage,
          rounds: record.requests.length,
          error: record.error,
          finishReason: record.assistant.finishReason,
          stopPolicy: record.assistant.stopPolicy,
          items: quiz?.type === 'quiz_given' ? quiz.items : null,
          calls: (record.assistant.toolCalls ?? []).map((c) => ({
            name: c.name,
            status: c.status,
            output: c.output,
          })),
          text: record.assistant.content,
        }) + '\n',
      );
      if (record.error && /401|403|credit|billing/i.test(record.error)) stopped = record.error;
      if (!quiz || stopped) return;
      if (turn + 1 < ASKS.length && quiz.type === 'quiz_given') {
        for (const it of quiz.items)
          await s.learner(
            {
              type: 'answer_quiz_item',
              quizId: quiz.quizId,
              itemId: it.id,
              choice: it.correct,
            } as never,
            record.assistant.id,
          );
      }
    }
  };
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < total && !stopped) {
        const n = next++;
        await session(n).catch((e) => console.error(`session ${n}:`, e.message));
      }
    }),
  );
  console.log(
    JSON.stringify({
      hash,
      model: model.id,
      sessions: next,
      cards,
      refusals,
      spent: +spent.toFixed(4),
      stopped,
    }),
  );
}
main().then(() => process.exit(0));
