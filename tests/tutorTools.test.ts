import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadModuleRuntimes } from '@/lib/modules';
import { getToolHandler } from '@/lib/tools/registry';
import type { ToolExecutionContext } from '@/lib/tools/execution';
import type { Message } from '@/lib/types';
import { CALCULUS, QUIZ_ITEMS } from '@/modules/tutor/engine/testSupport';
import { createTestStore } from './helpers/createTestStoreState';
import { makeChat } from './helpers/makeChat';

before(async () => {
  await loadModuleRuntimes();
});

let counter = 0;

function setup() {
  const chatId = `chat-tools-${(counter += 1)}`;
  const chat = makeChat({
    id: chatId,
    title: 'Tools',
    settings: { features: { tutor: { enabled: true } } },
  });
  const store = createTestStore();
  store.setState({ chats: [chat] });
  const logged: Array<{ name: string; ok: boolean }> = [];
  const inputs: unknown[] = [];

  const call = async (name: string, args: unknown, messageId = 'reply-1') => {
    const handler = getToolHandler(name);
    assert.ok(handler, `${name} is registered`);
    const assistantMessage: Message = {
      id: messageId,
      chatId,
      role: 'assistant',
      content: '',
      createdAt: 1,
    };
    const context = {
      chat,
      chatId,
      assistantMessage,
      userContent: '',
      searchProvider: 'openrouter',
      controller: new AbortController(),
      set: store.setState,
      get: store.getState,
      persistMessage: async () => {},
      logger: {
        start: ({ name: logged_name, input }: { name: string; input: unknown }) => {
          inputs.push(input);
          return {
            success: () => logged.push({ name: logged_name, ok: true }),
            error: () => logged.push({ name: logged_name, ok: false }),
          };
        },
      },
    } as unknown as ToolExecutionContext;
    return handler({
      toolCall: {
        id: `${name}-call`,
        type: 'function',
        function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) },
      },
      parsedArgs: typeof args === 'string' ? {} : (args as Record<string, unknown>),
      context,
      aggregatedResults: [],
    });
  };

  const session = () => store.getState().tutorSessions[chatId];
  return { chatId, store, call, session, logged, inputs };
}

const planArgs = {
  goal: CALCULUS.goal,
  topics: CALCULUS.nodes.map((node) => ({ ...node, prerequisites: node.prerequisites })),
};

async function teaching() {
  const t = setup();
  const proposed = await t.call('propose_plan', planArgs, 'reply-plan');
  assert.equal(proposed.usedTool, true);
  const proposalId = t.session().state.proposal!.proposalId;
  await t.store
    .getState()
    .dispatchTutor(
      t.chatId,
      { by: 'learner', type: 'approve_plan', proposalId },
      { by: 'learner', messageId: 'reply-plan' },
    );
  return t;
}

test('a card applies through the engine, ends the turn, and belongs to the reply', async () => {
  const t = setup();
  const outcome = await t.call('ask_intake', {
    questions: [
      { question: 'What is your goal?', options: [{ label: 'Exam' }, { label: 'Curiosity' }] },
      {
        question: 'What do you know already?',
        options: [{ label: 'Complete beginner' }, { label: 'Some' }],
      },
    ],
  });

  assert.equal(outcome.usedTool, true);
  assert.equal(outcome.usedContentTool, true);
  assert.equal(outcome.endsTurn, 'after_text');
  assert.deepEqual(outcome.result, {
    ok: true,
    shown: 'intake',
    note: 'The learner sees your questions. Wait for their answers.',
  });
  // Put up without a word, the card asks the tutor to introduce it.
  assert.equal(outcome.resultBeforeText?.shown, 'intake');
  assert.match(String(outcome.resultBeforeText?.note), /introducing it/);
  assert.match(String(outcome.resultBeforeText?.note), /Do not call tools/);
  const [event] = t.session().events;
  assert.equal(event.type, 'intake_asked');
  assert.equal(event.by, 'tutor');
  assert.equal(event.messageId, 'reply-1');
  assert.deepEqual(t.session().state.awaiting?.kind, 'intake');
  assert.deepEqual(t.logged, [{ name: 'ask_intake', ok: true }]);
});

test('bad arguments come back as a structured error, never a throw or a silent success', async () => {
  const t = setup();
  const json = await t.call('ask_intake', '{not json');
  assert.equal(json.usedTool, false);
  assert.equal(json.endsTurn, undefined);
  assert.equal(json.result?.ok, false);
  assert.equal(json.result?.error, 'invalid_arguments');
  assert.ok(typeof json.result?.hint === 'string' && json.result.hint.length > 0);

  const shape = await t.call('give_quiz', { items: [] });
  assert.equal(shape.result?.error, 'invalid_arguments');
  assert.equal(t.session()?.events.length ?? 0, 0);
  assert.deepEqual(
    t.logged.map((l) => l.ok),
    [false, false],
  );
});

test('the engine’s gate refuses with a hint: no quiz before a plan, no unknown topic', async () => {
  const t = setup();
  const early = await t.call('give_quiz', { items: QUIZ_ITEMS });
  assert.equal(early.usedTool, false);
  assert.equal(early.result?.error, 'wrong_phase');

  const tt = await teaching();
  const unknown = await tt.call('record_evidence', {
    kind: 'applied',
    note: 'Did it',
    topicId: 'integrals',
  });
  assert.equal(unknown.result?.error, 'unknown_node');
  assert.match(String(unknown.result?.hint), /limits/);
});

test('a state tool returns the new estimate and does not end the turn', async () => {
  const t = await teaching();
  const outcome = await t.call('record_evidence', { kind: 'applied', note: 'Solved one' });
  assert.equal(outcome.usedTool, true);
  assert.equal(outcome.usedContentTool, false);
  assert.equal(outcome.endsTurn, false);
  assert.equal(outcome.resultBeforeText, undefined);
  assert.deepEqual(outcome.result, {
    ok: true,
    id: 'limits',
    mastery: 51,
    band: 'practising',
    was: 30,
  });
});

test('a quiz replays without its answer keys', async () => {
  const t = await teaching();
  const outcome = await t.call('give_quiz', {
    items: [
      { question: 'lim x->0 of x?', choices: ['0', '1'], correct: 0, explanation: 'It is 0' },
    ],
  });
  assert.equal(outcome.endsTurn, 'after_text');
  assert.deepEqual(outcome.replay?.arguments, {
    items: [{ question: 'lim x->0 of x?', choices: ['0', '1'] }],
  });
  assert.ok(!JSON.stringify(outcome.result).includes('correct'));
  // The key stays in the log, where the engine grades with it.
  const quiz = Object.values(t.session().state.quizzes)[0];
  assert.equal(quiz.items[0].correct, 0);
});

test('the working behind a key reaches neither the replay, the log, the result nor the lesson', async () => {
  const t = await teaching();
  const item = {
    question: 'lim x->0 of x?',
    working: 'SECRET: x goes to 0',
    choices: ['0', '1'],
    check: [
      { why: 'SECRET match', right: true },
      { why: 'SECRET miss', right: false },
    ],
    correct: 0,
  };
  const given = await t.call('give_quiz', { items: [item] });
  assert.equal(given.result?.ok, true);
  assert.equal(given.result?.adjusted, undefined);
  const refused = await t.call('give_quiz', { items: [{ ...item, correct: 1 }] });
  assert.equal(refused.result?.error, 'invalid_arguments');
  assert.equal(t.inputs.length, 3);
  assert.doesNotMatch(JSON.stringify([given, refused, t.inputs, t.session()]), /SECRET/);
});

test('two state tools in one round both land, in order', async () => {
  const t = await teaching();
  // Enough evidence to complete as mastered: the second call must see the first.
  await t.call('record_evidence', { kind: 'applied', note: 'Applied it', weight: 0.7 }, 'reply-0');
  const [evidence, complete] = await Promise.all([
    t.call('record_evidence', { kind: 'insight', note: 'Saw why', weight: 0.5 }),
    t.call('complete_topic', {}),
  ]);
  assert.equal(evidence.result?.ok, true);
  assert.equal(complete.result?.ok, true);
  assert.equal(complete.result?.phase, 'interlude');
  const kinds = t.session().events.map((e) => e.type);
  assert.deepEqual(kinds.slice(-3), ['evidence_recorded', 'evidence_recorded', 'topic_completed']);
});

const revisedArgs = {
  ...planArgs,
  topics: [
    ...planArgs.topics,
    {
      name: 'Implicit differentiation',
      objectives: ['Differentiate a relation'],
      prerequisites: ['Chain rule'],
    },
  ],
};

test('a Hub previewing a proposal follows the revision that replaces it', async () => {
  const t = setup();
  t.store.setState({ selectedChatId: t.chatId });
  await t.call('propose_plan', planArgs, 'reply-plan');
  const first = t.session().state.proposal!;
  // "View full plan" on the card, then "Suggest changes" on it.
  t.store.getState().setUI({ plan: { rightPanelOpen: true, sheetPlanOverride: first.plan } });
  const declined = await t.store.getState().dispatchTutor(
    t.chatId,
    {
      by: 'learner',
      type: 'decline_plan',
      proposalId: first.proposalId,
      feedback: 'Add one more topic',
    },
    { by: 'learner', messageId: 'reply-plan' },
  );
  assert.equal(declined.ok, true);

  await t.call('propose_plan', revisedArgs, 'reply-revision');
  const revision = t.session().state.proposal!;
  assert.notEqual(revision.proposalId, first.proposalId);
  assert.equal(revision.plan.nodes.length, 4);
  assert.equal(t.store.getState().ui.plan?.sheetPlanOverride, revision.plan);
});

test('a proposal leaves a Hub that previews no proposal, or another chat, alone', async () => {
  const t = setup();
  t.store.setState({ selectedChatId: t.chatId });
  await t.call('propose_plan', planArgs, 'reply-plan');
  assert.equal(t.store.getState().ui.plan?.sheetPlanOverride, null, 'nothing opens by itself');

  const first = t.session().state.proposal!;
  t.store.getState().setUI({ plan: { sheetPlanOverride: first.plan } });
  t.store.setState({ selectedChatId: 'another-chat' });
  await t.call('propose_plan', revisedArgs, 'reply-revision');
  assert.equal(t.store.getState().ui.plan?.sheetPlanOverride, first.plan);
});
