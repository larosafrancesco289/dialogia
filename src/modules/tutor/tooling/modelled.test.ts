// A modelled learner played end to end against a scripted tutor, reader and voice.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createPipelineClient } from '@/lib/agent/pipelineClient';
import type { ModelMessage } from '@/lib/transport/contracts';
import type { Persona, Traits } from '@/modules/tutor/tooling/knowledge';
import { parseReading, playModelledLearner } from '@/modules/tutor/tooling/modelled';
import { StepRun } from '@/modules/tutor/tooling/stepwise';

const PERSONA: Persona = {
  skills: [{ id: 'add', covers: 'adding fractions', start: 0.01 }],
  ideas: [{ id: 'across', belief: 'Add the bottoms.', shows: '1/2 + 1/3 = 2/5' }],
  voice: 'You are Maya.',
};

const pipeline = createPipelineClient({
  streamChatCompletion: async ({ callbacks }) => {
    callbacks?.onToken?.('What is 1/2 + 1/3?');
    callbacks?.onDone?.('What is 1/2 + 1/3?', {
      finishReason: 'stop',
      usage: { prompt_tokens: 100, completion_tokens: 20, cost: 0.001 },
    });
  },
});

const reading = (over: object = {}) =>
  JSON.stringify({
    feedback: ['explained'],
    taught: [],
    confronted: [],
    questions: [{ text: 'What is 1/2 + 1/3?', skill: 'add', idea: 'across' }],
    lecture: false,
    ...over,
  });

async function play(options: {
  read: () => string;
  voice: (content: string) => string;
  checks: string[];
  traits?: Traits;
  maxMoves?: number;
}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tutor-modelled-'));
  const run = await StepRun.create(
    dir,
    { tutorModel: 'provider/tutor', provider: 'openrouter', persona: 'test' },
    { pipeline },
  );
  const text = (messages: ModelMessage[]) => String(messages.at(-1)?.content);
  const voiced: string[] = [];
  const ended = await playModelledLearner({
    run,
    persona: PERSONA,
    traits: { goal: 'add', ...options.traits },
    maxMoves: options.maxMoves ?? 2,
    seed: 3,
    voice: async (messages) => {
      voiced.push(text(messages));
      return { text: options.voice(voiced.at(-1)!), cost: 0.01 };
    },
    reader: async (messages) => ({
      text: String(messages[0].content).startsWith('You check')
        ? JSON.stringify({ answers: [options.checks.shift() ?? 'wrong'] })
        : options.read(),
      cost: 0.01,
    }),
  });
  const file = (name: string) => fs.readFile(path.join(dir, 'learner', name), 'utf8');
  const lines = async (name: string) =>
    (await file(name))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
  return {
    ended,
    voiced,
    cost: run.meta.learnerCost ?? 0,
    truth: await lines('truth.jsonl'),
    moves: await lines('moves.jsonl'),
    outcome: JSON.parse(await file('outcome.json')),
  };
}

const say = (message: string) => JSON.stringify({ move: 'say', args: [message] });

test('the program decides the answer, the voice words it, and an off-brief answer is redone', async () => {
  const run = await play({
    read: () => reading(),
    voice: (content) => say(content.includes('did not follow') ? '2/5?' : '5/6'),
    checks: ['right', 'wrong'],
  });
  assert.equal(run.ended, 'out of moves');
  assert.match(run.voiced[0], /first message/);
  assert.match(run.voiced[1], /answer it wrong, because you believe this: Add the bottoms\./);
  assert.match(run.voiced[2], /You wrote: 5\/6\nThat did not follow the brief/);
  assert.equal(run.moves[1].said, 'say 2/5?');
  assert.equal(run.moves[1].attempts[0].outcome, 'idea');
  assert.deepEqual(
    run.truth.map((line) => [line.move, line.ideas.across]),
    [
      [0, 'held'],
      [1, 'held'],
      [2, 'held'],
    ],
  );
  assert.ok(run.truth[2].skills.add > run.truth[1].skills.add);
  assert.equal(run.outcome.learner, 2);
  assert.equal(run.outcome.checked, 1);
  assert.equal(run.outcome.redone, 1);
  assert.equal(run.outcome.slips, 0);
  assert.ok(run.outcome.gain > run.outcome.gainWeekLater);
  assert.equal(run.outcome.goalGainWeekLater, run.outcome.gainWeekLater, 'its only skill');
  // Two readings, three tries at a move, two checks.
  assert.ok(Math.abs(run.cost - 0.07) < 1e-9);
});

test('an answer that stays off the brief is counted, and taken as what the learner did', async () => {
  const run = await play({
    read: () => reading(),
    voice: () => say('5/6'),
    checks: ['right', 'right'],
  });
  assert.equal(run.outcome.slips, 1);
  assert.equal(run.moves[1].attempts[0].outcome, 'right');
});

test('a question off the list is decided too, and never left to the voice', async () => {
  const run = await play({
    read: () =>
      reading({ questions: [{ text: 'How far is it in all?', skill: 'other', idea: null }] }),
    voice: () => say('70'),
    checks: ['wrong'],
  });
  assert.match(run.voiced[1], /On "How far is it in all\?": (answer it|you don't know)/);
  assert.equal(run.outcome.offList, 1);
  assert.deepEqual(Object.keys(run.outcome.end), ['add']);
  assert.equal(run.outcome.gain, 0);
});

test('a learner with little patience leaves a lecture', async () => {
  const run = await play({
    read: () => reading({ questions: [], lecture: true }),
    voice: () => say('ok'),
    checks: [],
    traits: { patience: 2 },
    maxMoves: 9,
  });
  assert.equal(run.ended, 'the learner lost patience and left');
  assert.equal(run.outcome.moves, 2);
  assert.match(run.voiced[1], /close to leaving/);
});

test('a session whose tutor turn cannot be read stops and still says so', async () => {
  const run = await play({ read: () => 'Hmm.', voice: () => say('hi'), checks: [] });
  assert.match(run.ended, /3 readings/);
  assert.equal(run.outcome.moves, 1);
});

test('a reading keeps only known names, and takes card questions from the app', () => {
  const card = [
    { question: 'Q1', choices: ['a', 'b'] },
    { question: 'Q2', choices: ['a', 'b'] },
  ];
  const out = parseReading(
    reading({
      taught: [
        { skill: 'juggling', how: 'explained' },
        { skill: 'add', how: 'explained' },
      ],
      confronted: [{ idea: 'across', how: 'smiled at' }],
      questions: [
        { text: 'x', skill: 'add', idea: 'across', card: 2, right: 'B', idea_choice: 'Z' },
      ],
    }),
    PERSONA,
    card,
  );
  assert.deepEqual(out.taught, [{ skill: 'add', how: 'explained' }]);
  assert.deepEqual(out.confronted, []);
  assert.deepEqual(
    out.questions.map((q) => [q.text, q.skill, q.card?.right, q.card?.ideaChoice]),
    [
      ['Q1', 'other', undefined, undefined],
      ['Q2', 'add', 1, undefined],
    ],
  );
  assert.throws(() => parseReading('{}', PERSONA, card), /questions/);
});
