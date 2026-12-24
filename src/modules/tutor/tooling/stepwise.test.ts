// The stepper end to end with a scripted tutor model: a chat created, then reopened from its
// folder for every move with the in-memory database emptied in between, as a fresh process
// finds it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { learnerWords } from '@/modules/tutor/engine/testSupport';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createPipelineClient } from '@/lib/agent/pipelineClient';
import { repository } from '@/lib/db';
import type { ModelMessage, ToolCall } from '@/lib/transport/contracts';
import type { TransportStreamParams } from '@/lib/transport/types';
import { playLearner } from '@/modules/tutor/tooling/learner';
import { StepRun } from '@/modules/tutor/tooling/stepwise';

let ids = 0;
const call = (name: string, args: Record<string, unknown>): ToolCall => ({
  id: `call-${++ids}`,
  type: 'function',
  function: { name, arguments: JSON.stringify(args) },
});

function textOf(content: ModelMessage['content'] | undefined): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.map((b) => ('text' in b && typeof b.text === 'string' ? b.text : '')).join('');
}

function reply(params: TransportStreamParams, text: string, toolCalls: ToolCall[] = []) {
  if (text) params.callbacks?.onToken?.(text);
  params.callbacks?.onDone?.(text, {
    finishReason: toolCalls.length ? 'tool_calls' : 'stop',
    toolCalls,
    usage: { prompt_tokens: 100, completion_tokens: 20, cost: 0.001 },
  });
}

const PLAN = {
  goal: 'Fractions',
  topics: [
    { id: 'equivalent', name: 'Equivalent fractions', objectives: ['Rewrite 1/2 as 2/4'] },
    {
      id: 'adding',
      name: 'Adding fractions',
      objectives: ['Add with unlike denominators'],
      prerequisites: ['equivalent'],
    },
  ],
};

/** Intake, a plan, a quiz, then plain teaching: each move's first round, and quiet after it. */
/** The learner's message as the latest request sent it, state note included. */
let lastSent = '';

function tutor(params: TransportStreamParams): void {
  const messages = params.messages;
  const lastUser = messages.map((m) => m.role).lastIndexOf('user');
  lastSent = textOf(messages[lastUser]?.content);
  const said = learnerWords(lastSent);
  const round = messages.slice(lastUser + 1).filter((m) => m.role === 'assistant').length + 1;
  if (round > 1) return reply(params, '');
  if (said.startsWith('Answered the opening')) {
    return reply(params, 'Here is a plan.', [call('propose_plan', PLAN)]);
  }
  if (said === 'Approved the plan') {
    return reply(params, 'A quick check.', [
      call('give_quiz', {
        items: [
          { question: 'Is 2/4 equal to 1/2?', choices: ['Yes', 'No'], correct: 0 },
          {
            question: 'Which equals 3/6?',
            choices: ['1/3', '1/2', '2/3'],
            correct: 1,
            explanation: 'Divide top and bottom by 3.',
          },
        ],
      }),
    ]);
  }
  if (said.startsWith('Answered the quiz')) return reply(params, 'Good. Now try 1/3 = ?/9.');
  if (lastSent.includes('Phase: intake')) {
    return reply(params, 'First, a question.', [
      call('ask_intake', {
        questions: [
          {
            question: 'How do fractions feel?',
            options: [{ label: 'Shaky' }, { label: 'Fine' }],
          },
          {
            question: 'What for?',
            allowMultiple: true,
            options: [{ label: 'School' }, { label: 'Work' }, { label: 'Fun' }],
          },
        ],
      }),
    ]);
  }
  return reply(params, `You said: ${said}`);
}

/** The marker finds the one answer typed in the lesson right, for a cost of its own. */
const pipeline = createPipelineClient({
  streamChatCompletion: async (p) => tutor(p),
  chatCompletion: async ({ model }) => ({
    id: 'mark',
    object: 'chat.completion',
    created: 0,
    model,
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: '{"line": "s1", "result": "right", "helped": false}',
        },
      },
    ],
    usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.0004 },
  }),
});

/** A move in a "fresh process": the database holds nothing of the chat until the run restores it. */
async function move<T>(dir: string, act: (run: StepRun) => Promise<T>): Promise<T> {
  const saved = JSON.parse(await fs.readFile(path.join(dir, 'session.json'), 'utf8'));
  await repository.deleteChatAndMessages(saved.chat.id);
  await repository.deleteTutorEvents(saved.chat.id);
  return act(await StepRun.open(dir, { pipeline }));
}

test('a stepped chat survives being reopened between every move, and shows what the UI would', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tutor-step-'));
  await StepRun.create(
    dir,
    { tutorModel: 'provider/tutor', provider: 'openrouter', persona: 'test' },
    { pipeline },
  );

  let screen = await move(dir, (run) => run.say('I want to learn fractions'));
  assert.match(screen, /INTAKE CARD\n1\. How do fractions feel\? \(pick one\)\n {3}A\. Shaky/);
  assert.match(screen, /YOUR MOVES: intake/);

  screen = await move(dir, (run) => run.intake(['1:A', '2:A,C']));
  assert.match(screen, /PLAN PROPOSAL CARD: Fractions/);
  assert.match(screen, /2\. Adding fractions\n {3}You will: Add with unlike denominators/);

  screen = await move(dir, (run) => run.approve());
  assert.match(screen, /QUIZ CARD/);
  assert.match(
    screen,
    /1\. Equivalent fractions: in progress, 0 of 1 shown\n {3}line 1: Rewrite 1\/2 as 2\/4 \(Not asked yet/,
  );

  await assert.rejects(
    move(dir, (run) => run.answer(['A'])),
    /2 unanswered question/,
  );
  screen = await move(dir, (run) => run.answer(['A', 'C']));
  assert.match(screen, /1\. You chose A: correct\./);
  assert.match(screen, /2\. You chose C: not quite \(the answer was B\)\. Divide top and bottom/);
  assert.match(screen, /TUTOR\nGood\. Now try 1\/3 = \?\/9\./);

  screen = await move(dir, (run) => run.hub('known-line', '1', '1'));
  assert.match(screen, /You said: I know this: Rewrite 1\/2 as 2\/4/);

  // Nine days away: the saved chat moves into the past, and the tutor reads the gap.
  const before = JSON.parse(await fs.readFile(path.join(dir, 'session.json'), 'utf8'));
  screen = await move(dir, (run) => run.wait(9));
  assert.match(screen, /^9 day\(s\) later/);
  assert.match(
    screen,
    /1\. Equivalent fractions: in progress, 0 of 1 shown, studied 9 day\(s\) ago/,
  );
  const after = JSON.parse(await fs.readFile(path.join(dir, 'session.json'), 'utf8'));
  assert.equal(after.events[0].at, before.events[0].at - 9 * 24 * 60 * 60 * 1000);
  assert.deepEqual(after.waits, [{ afterExchange: 5, days: 9 }]);
  screen = await move(dir, (run) => run.say('Hello again'));
  assert.match(lastSent, /Back after a break: the last exchange here was 9 days ago\./);
  assert.match(
    lastSent,
    /- Equivalent fractions \[equivalent\]: in progress; .*last studied 9 days ago/,
  );

  const { checks } = await move(dir, (run) => run.finish());
  assert.ok(checks.length > 0);
  const transcript = JSON.parse(await fs.readFile(path.join(dir, 'transcript.json'), 'utf8'));
  assert.equal(transcript.exchanges.length, 6);
  assert.deepEqual(transcript.waits, [{ afterExchange: 5, days: 9 }]);
  assert.equal(transcript.meta.scenario, 'test');
  assert.match(transcript.promptHash, /^[0-9a-f]{12}$/);
  // Six replies, and the mark on the answer typed last.
  assert.ok(Math.abs(transcript.cost - 0.0064) < 1e-9, String(transcript.cost));
  assert.match(await fs.readFile(path.join(dir, 'report.txt'), 'utf8'), /Persona test/);
});

test('a spending stop counts every session under its folder, and needs a price', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tutor-budget-'));
  const spend = createPipelineClient({
    streamChatCompletion: async (params) => {
      params.callbacks?.onToken?.('Hello.');
      params.callbacks?.onDone?.('Hello.', {
        finishReason: 'stop',
        usage: { prompt_tokens: 100, completion_tokens: 20, cost: 0.4 },
      });
    },
  });
  const start = async (name: string, provider: 'anthropic' | 'openrouter') => {
    const dir = path.join(root, name);
    const budget = { root, usd: 0.5 };
    await StepRun.create(dir, { tutorModel: 'x/tutor', provider, budget }, { pipeline: spend });
    return dir;
  };
  const say = async (dir: string) => {
    const run = await StepRun.open(dir, { pipeline: spend });
    (run as unknown as { model: { pricing?: object } }).model.pricing = { prompt: 1 };
    return run.say('Hi');
  };
  const a = await start('batch/a', 'openrouter');
  const b = await start('batch/b', 'openrouter');
  assert.match(await say(a), /Hello\./);
  assert.match(await say(b), /Hello\./);
  await assert.rejects(say(a), /Spending stop: \$0\.80 of \$0\.50 is spent/);

  const unpriced = await StepRun.open(b, { pipeline: spend });
  await assert.rejects(unpriced.say('Hi'), /no price is known/);
  // The learner can still end the session.
  assert.ok((await unpriced.finish()).checks.length > 0);
});

test('a model plays the learner: its moves run, its hidden state and cost are kept', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tutor-play-'));
  const run = await StepRun.create(
    dir,
    { tutorModel: 'provider/tutor', provider: 'openrouter', persona: 'test' },
    { pipeline },
  );
  const truth = (n: number) => ({ skills: { add: n }, ideas: { across: 'held' }, why: 'x' });
  const answers = [
    JSON.stringify({ truth: truth(0.1), move: 'say', args: ['I want to learn fractions'] }),
    'Let me think about that.',
    JSON.stringify({ truth: truth(0.2), move: 'approve', args: [] }),
    '```json\n' +
      JSON.stringify({ truth: truth(0.2), move: 'intake', args: ['1:A', '2:C'] }) +
      '\n```',
    JSON.stringify({ truth: truth(0.3), move: 'approve', args: [] }),
  ];
  const seen: string[] = [];
  const ended = await playLearner({
    run,
    guide: 'GUIDE',
    persona: 'PERSONA',
    maxMoves: 2,
    random: () => 0.42,
    llm: async (messages) => {
      seen.push(textOf(messages.at(-1)?.content));
      return { text: answers[seen.length - 1], cost: 0.01 };
    },
  });
  assert.equal(ended, 'out of moves');
  assert.match(seen[0], /DICE: 42 42/);
  assert.match(seen[2], /That was not played/);
  assert.match(seen[3], /That was not played: There is no proposal card open/);
  assert.match(seen[4], /PLAN PROPOSAL CARD[\s\S]*You are out of moves/);
  const lines = (await fs.readFile(path.join(dir, 'learner', 'truth.jsonl'), 'utf8'))
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as { move: number; skills: { add: number } });
  assert.deepEqual(
    lines.map((line) => [line.move, line.skills.add]),
    [
      [0, 0.1],
      [1, 0.2],
      [2, 0.3],
    ],
  );
  const saved = JSON.parse(await fs.readFile(path.join(dir, 'session.json'), 'utf8'));
  assert.equal(saved.exchanges.length, 2);
  assert.ok(Math.abs(saved.meta.learnerCost - 0.05) < 1e-9);
});
