// A whole tutoring session through the real turn pipeline (compose, agent loop,
// registry, handlers, store, engine), with a scripted model in place of the network.

import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { composeTurn } from '@/lib/agent/compose';
import { createTurnLifecycle } from '@/lib/agent/orchestrator/lifecycle';
import { runTurn } from '@/lib/agent/orchestrator/turn';
import { createPipelineClient, type PipelineClient } from '@/lib/agent/pipelineClient';
import { regenerate } from '@/lib/agent/regenerate';
import { buildTransportAuth } from '@/lib/auth/transport';
import { loadModuleRuntimes } from '@/lib/modules';
import { createModelIndex } from '@/lib/models';
import { createAssistantMessage, createUserMessage } from '@/lib/messages/createMessage';
import {
  appendMessagesToChat,
  getMessagesForChat,
  findMessage,
  updateMessage,
} from '@/lib/messages/transcripts';
import { resolveTurnSettings } from '@/lib/settings/resolve';
import { OPENROUTER_ENDPOINT } from '@/lib/transport/endpoints';
import type {
  StreamCallbacks,
  TransportChatParams,
  TransportStreamParams,
} from '@/lib/transport/types';
import type { ModelMessage, ToolCall } from '@/lib/agent/types';
import type { Message, ModelDescriptor } from '@/lib/types';
import { toolCallInFlight } from '@/lib/ui/streaming';
import { buildAnthropicBody } from '@/lib/anthropic/request';
import { buildChatBody } from '@/lib/openrouter/request';
import { TUTOR_TOOL_NAMES, shownCount } from '@/modules/tutor/engine';
import { markSettled } from '@/modules/tutor/agent/marking';
import { TUTOR_SYSTEM_PROMPT } from '@/modules/tutor/agent/systemPrompt';
import { createTestStore } from './helpers/createTestStoreState';
import { makeChat } from './helpers/makeChat';

before(async () => {
  await loadModuleRuntimes();
});

const model: ModelDescriptor = {
  id: 'provider/tutor-model',
  name: 'Tutor Model',
  context_length: 32000,
  pricing: undefined,
  raw: { supported_parameters: ['tools'] },
};

const call = (name: string, args: Record<string, unknown>, id: string): ToolCall => ({
  id,
  type: 'function',
  function: { name, arguments: JSON.stringify(args) },
});

/** Streams `text`, then ends the round with the given calls (if any). */
const reply = (callbacks: StreamCallbacks | undefined, text: string, toolCalls?: ToolCall[]) => {
  if (toolCalls?.length) {
    callbacks?.onToolCallDelta?.(
      toolCalls.map((tc, index) => ({ index, id: tc.id, function: { name: tc.function.name } })),
    );
  }
  if (text) callbacks?.onToken?.(text);
  callbacks?.onDone?.(text, {
    finishReason: toolCalls?.length ? 'tool_calls' : 'stop',
    toolCalls,
  });
};

const completion = (content: string) =>
  ({ choices: [{ message: { content } }] }) as Awaited<
    ReturnType<PipelineClient['chatCompletion']>
  >;

type Script = (round: number, callbacks: StreamCallbacks | undefined) => void;

function textOf(content: ModelMessage['content']): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((block) => ('text' in block && typeof block.text === 'string' ? block.text : ''))
    .join('\n\n');
}

const systemOf = (params: TransportStreamParams) =>
  textOf(params.messages.find((m) => m.role === 'system')?.content ?? '');

/** The latest message as sent: the state note, then the learner's words. */
const latestOf = (params: TransportStreamParams) =>
  textOf(params.messages.findLast((m) => m.role === 'user')?.content ?? '');

const toolNames = (params: TransportStreamParams) =>
  (params.tools ?? []).map((tool) => tool.function.name);

/** The tools the state note says are open. */
const openTools = (params: TransportStreamParams) =>
  latestOf(params)
    .match(/Tools open as this turn starts: ([^.]*)\./)![1]
    .split(', ');

type Wire = { tools?: unknown; system?: unknown; messages: Array<{ content?: unknown }> };

/** The markers say where to keep a copy, and move with the conversation; they are not part of it. */
const unmarked = (body: unknown): Wire =>
  JSON.parse(JSON.stringify(body, (key, value) => (key === 'cache_control' ? undefined : value)));

const asBlocks = (body: Wire): Wire => ({
  ...body,
  messages: body.messages.map((m) => ({
    ...m,
    content: typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content,
  })),
});

/** The request as each kind of provider gets it. */
const WIRE_BODIES: Record<string, (params: TransportStreamParams) => Wire> = {
  anthropic: (params) =>
    asBlocks(
      unmarked(
        buildAnthropicBody({
          ...params,
          model: 'anthropic-direct/claude-sonnet-5-6',
          stream: true,
        }),
      ),
    ),
  openrouter: (params) => asBlocks(unmarked(buildChatBody({ ...params, stream: true }))),
  local: (params) =>
    unmarked(
      buildChatBody({
        ...params,
        stream: true,
        allowProviderExtensions: false,
        capabilities: { tools: true },
      }),
    ),
};

/** The assistant tool calls a request carries, with the result each one got back. */
function toolExchanges(params: TransportStreamParams) {
  const out: Array<{ name: string; result: Record<string, unknown> }> = [];
  params.messages.forEach((message) => {
    if (message.role !== 'assistant' || !message.tool_calls?.length) return;
    for (const tc of message.tool_calls) {
      const answer = params.messages.find(
        (m): m is Extract<ModelMessage, { role: 'tool' }> =>
          m.role === 'tool' && m.tool_call_id === tc.id,
      );
      out.push({ name: tc.function.name, result: JSON.parse(answer?.content ?? '{}') });
    }
  });
  return out;
}

function session() {
  const chatId = `chat-turn-${Math.random().toString(36).slice(2)}`;
  const chat = makeChat({
    id: chatId,
    title: 'Calculus',
    settings: {
      modelId: model.id,
      system: 'You are a helpful assistant.',
      features: { tutor: { enabled: true, defaultModelId: model.id } },
    },
  });
  const store = createTestStore();
  store.setState({
    chats: [chat],
    selectedChatId: chatId,
    models: [model],
    modelIndex: createModelIndex([model]),
  });
  const auth = buildTransportAuth({ endpoint: OPENROUTER_ENDPOINT, apiKey: 'test-key' });
  let clock = 10_000;

  /** `mark` is what the marker writes back about `userText`; without one it reads as no answer. */
  const turn = async (userText: string, script: Script, mark: object = { result: 'none' }) => {
    const requests: TransportStreamParams[] = [];
    const marker: TransportChatParams[] = [];
    const pipeline = createPipelineClient({
      chatCompletion: async (params) => {
        marker.push(params);
        const content = JSON.stringify({ helped: false, tested: [], mixups: [], ...mark });
        return completion(content);
      },
      streamChatCompletion: async (params) => {
        requests.push(params);
        script(requests.length, params.callbacks);
      },
    });
    const prior = getMessagesForChat(store.getState(), chatId);
    const user = createUserMessage({ chatId, content: userText, createdAt: (clock += 1) });
    const assistant = createAssistantMessage({
      chatId,
      content: '',
      model: model.id,
      createdAt: (clock += 1),
    });
    store.setState((s) => appendMessagesToChat(s, chatId, [user, assistant]));
    const patchReply = (patch: Partial<Message>) =>
      store.setState((s) => updateMessage(s, chatId, assistant.id, (m) => ({ ...m, ...patch })));
    const lifecycle = createTurnLifecycle({
      chatId,
      assistantMessageId: assistant.id,
      isPrimary: true,
      priorMessages: prior,
      getChatForTurn: () => store.getState().chats[0],
      set: store.setState,
      get: store.getState,
      updateMessage: patchReply,
    });
    const settings = resolveTurnSettings({
      chat,
      ui: store.getState().ui,
      modelIndex: store.getState().modelIndex,
      modelId: model.id,
    });
    assert.equal(settings.tutorEnabled, true);
    await runTurn({
      chat,
      chatId,
      modelId: model.id,
      userContent: userText,
      assistantMessage: assistant,
      priorMessages: prior,
      ui: store.getState().ui,
      settings,
      controller: new AbortController(),
      baseTurnContext: {
        set: store.setState,
        get: store.getState,
        models: [model],
        modelIndex: store.getState().modelIndex,
        persistMessage: async () => {},
      },
      compose: composeTurn,
      streamFinal: async () => assert.fail('a tutor turn with tools is the agent loop'),
      authResolver: () => auth,
      hooks: lifecycle.hooks,
      pipeline,
    });
    await markSettled(chatId);
    return { requests, marker, message: () => findMessage(store.getState(), assistant.id)! };
  };

  /** Regenerates a reply the way the app does: retract what it recorded, then rerun it. */
  const regenerateReply = async (messageId: string, script: Script) => {
    const requests: TransportStreamParams[] = [];
    const pipeline = createPipelineClient({
      chatCompletion: async () => completion('{"result":"partly","helped":false,"line":"s1"}'),
      streamChatCompletion: async (params) => {
        requests.push(params);
        script(requests.length, params.callbacks);
      },
    });
    await store.getState().retractTutorReply(chatId, messageId);
    await regenerate({
      chat: store.getState().chats[0],
      chatId,
      targetMessageId: messageId,
      messages: getMessagesForChat(store.getState(), chatId),
      turn: {
        auth,
        set: store.setState,
        get: store.getState,
        models: [model],
        modelIndex: store.getState().modelIndex,
        persistMessage: async () => {},
      },
      controller: new AbortController(),
      pipeline,
    });
    return { requests, message: () => findMessage(store.getState(), messageId)! };
  };

  const tutor = () => store.getState().tutorSessions[chatId];
  return { chatId, store, turn, tutor, regenerateReply };
}

const PLAN = {
  goal: 'Differentiate composite functions',
  rationale: 'Limits first, because derivatives are built from them.',
  topics: [
    { id: 'limits', name: 'Limits', objectives: ['Evaluate simple limits'] },
    {
      id: 'derivatives',
      name: 'Derivatives',
      objectives: ['Apply the power rule'],
      prerequisites: ['limits'],
    },
  ],
};

test('a learner who types past the plan twice gets the lesson, marked', async () => {
  const s = session();
  await s.turn('Teach me limits.', (_, cb) =>
    reply(cb, 'What is the limit of x at 2?', [call('propose_plan', PLAN, 'call-plan')]),
  );
  await s.turn('2', (_, cb) => reply(cb, 'Yes. And of x + 1 at 2?'));
  assert.equal(s.tutor().state.phase, 'proposal');
  const past = await s.turn('3', (_, cb) => reply(cb, 'Yes. And of 5x at 1?'), {
    result: 'right',
    line: 's1',
  });
  assert.match(latestOf(past.requests[0]), /so the app has begun it/);
  assert.equal(s.tutor().state.currentNodeId, 'limits');
  assert.equal(s.tutor().state.marks.length, 1);
});

test('a tutoring session runs intake, plan, teaching and a chapter break through one pathway', async () => {
  const s = session();

  // ---- Turn 1, intake: the tutor proposes a plan; the card ends the turn.
  const first = await s.turn('I want to learn to differentiate composite functions.', (_, cb) =>
    reply(cb, 'Here is a plan to get you there.', [call('propose_plan', PLAN, 'call-plan')]),
  );
  assert.equal(first.requests.length, 1, 'a card ends the turn without another model call');
  const [intakeRequest] = first.requests;
  const intakeSystem = systemOf(intakeRequest);
  assert.ok(intakeSystem.startsWith(TUTOR_SYSTEM_PROMPT), 'the tutor prompt replaces the base');
  assert.ok(!intakeSystem.includes('You are a helpful assistant.'));
  assert.ok(latestOf(intakeRequest).includes('Phase: intake'));
  assert.deepEqual(toolNames(intakeRequest), TUTOR_TOOL_NAMES);
  assert.deepEqual(openTools(intakeRequest), ['ask_intake', 'give_diagnostic', 'propose_plan']);

  const planMessage = first.message();
  assert.equal(planMessage.content, 'Here is a plan to get you there.');
  assert.equal(planMessage.tutorSeq, 0);
  assert.equal(planMessage.toolRounds?.[0]?.calls[0]?.name, 'propose_plan');
  assert.equal(s.tutor().state.phase, 'proposal');
  assert.equal(s.tutor().state.proposal?.messageId, planMessage.id);

  // ---- The learner approves on the card: a learner command, then a short message.
  const approved = await s.store
    .getState()
    .dispatchTutor(
      s.chatId,
      { by: 'learner', type: 'approve_plan', proposalId: s.tutor().state.proposal!.proposalId },
      { by: 'learner', messageId: planMessage.id },
    );
  assert.equal(approved.ok, true);
  assert.equal(s.tutor().state.currentNodeId, 'limits');
  // ---- Two answers of their own, each marked by the app once the reply to it is written.
  const right = { result: 'right', line: 's1' };
  const asked = await s.turn('Approved the plan.', (_, cb) =>
    reply(cb, 'What is the limit of x + 1 at 2?'),
  );
  const answered = await s.turn('3', (_, cb) => reply(cb, 'Yes. And of 5x at 1?'), right);
  assert.equal(answered.marker.length, 1);
  assert.match(
    JSON.stringify(answered.marker[0].messages),
    /Evaluate simple limits.*limit of x \+ 1 at 2.*And of 5x at 1/,
  );
  assert.equal(answered.requests.length, 1, 'the mark costs the tutor no round');
  assert.equal(s.tutor().events.at(-1)?.messageId, answered.message().id);

  // ---- Closing: the answer that finishes the list is marked after the reply that closes on it.
  const second = await s.turn(
    '5',
    (round, cb) => {
      if (round === 1) {
        reply(cb, 'Right again: you put the value in because nothing breaks there.', [
          call('complete_topic', { note: 'Solid on limits' }, 'c3'),
        ]);
        return;
      }
      reply(cb, 'That closes the chapter on limits.');
    },
    right,
  );
  assert.equal(second.requests.length, 2);
  const [teachRequest, closingRequest] = second.requests;

  // What the tutor read: the state block, and the learner's approval as authoritative.
  const approvedNote = latestOf(asked.requests[0]);
  assert.ok(approvedNote.includes("Since the learner's last message"));
  assert.ok(approvedNote.includes('- Approved your plan proposal.'));
  const teachNote = latestOf(teachRequest);
  assert.ok(teachNote.includes('Phase: teaching'));
  assert.match(teachNote, /1\. Evaluate simple limits \[right once on their own/);
  assert.match(teachNote, /right, on their own: .*close the topic/);
  assert.ok(teachNote.includes('Current topic: Limits [limits]'));
  assert.ok(openTools(teachRequest).includes('give_quiz'));
  assert.ok(!openTools(teachRequest).includes('ask_intake'));

  // Turn 1's round came back as a real tool call and result, not as text.
  assert.deepEqual(
    toolExchanges(teachRequest).map((x) => x.name),
    ['propose_plan'],
  );
  assert.equal(toolExchanges(teachRequest)[0].result.shown, 'plan_proposal');

  const [closed] = toolExchanges(closingRequest).slice(-1);
  assert.deepEqual([closed.name, closed.result.ok], ['complete_topic', true]);
  assert.equal(closed.result.phase, 'interlude');

  const teachMessage = second.message();
  assert.equal(
    teachMessage.content,
    'Right again: you put the value in because nothing breaks there.\n\nThat closes the chapter on limits.',
  );
  const turnEvents = s.tutor().events.filter((e) => e.messageId === teachMessage.id);
  assert.deepEqual(
    turnEvents.map((e) => e.type),
    ['topic_completed', 'answer_marked', 'evidence_recorded'],
  );
  assert.equal(s.tutor().state.phase, 'interlude');
  const limits = s.tutor().state.plan!.nodes[0];
  assert.deepEqual(shownCount(s.tutor().state, limits), { shown: 1, total: 1 });

  // ---- Turn 3, the chapter break: the next request carries the interlude and every round.
  const third = await s.turn('What comes next?', (_, cb) =>
    reply(cb, 'Derivatives, whenever you are ready.'),
  );
  const [breakRequest] = third.requests;
  const breakNote = latestOf(breakRequest);
  assert.ok(breakNote.includes('Phase: interlude'));
  assert.ok(breakNote.includes('Next in the plan: Derivatives [derivatives]'));
  assert.ok(!breakNote.includes("Since the learner's last message"), 'nothing changed since');
  assert.ok(openTools(breakRequest).includes('start_topic'));
  // Only as a refresher on the finished topic: no topic is in progress.
  assert.ok(openTools(breakRequest).includes('give_quiz'));
  assert.ok(!openTools(breakRequest).includes('complete_topic'));
  assert.deepEqual(
    toolExchanges(breakRequest).map((x) => x.name),
    ['propose_plan', 'complete_topic'],
  );
  // Replayed history never carries an answer key or a failed call's secrets.
  assert.ok(!JSON.stringify(breakRequest.messages).includes('"correct"'));

  // ---- Turn 4, one turn: start the next topic, then quiz it. The gate
  // reads the state each call meets, so the quiz goes on the topic just started.
  const fourth = await s.turn('Go on.', (round, cb) => {
    if (round === 1) {
      reply(cb, 'On to derivatives.', [call('start_topic', { nodeId: 'derivatives' }, 'c4')]);
      return;
    }
    reply(cb, 'A quick check first.', [
      call(
        'give_quiz',
        { items: [{ question: 'd/dx x^2?', choices: ['x', '2x'], correct: 1 }] },
        'c5',
      ),
    ]);
  });
  assert.equal(fourth.requests.length, 2);
  // Everything a provider can keep from one request to the next stays word for word the same:
  // tools, system prompt, and the conversation up to the learner's latest message.
  const all = [intakeRequest, asked.requests[0], teachRequest, breakRequest, fourth.requests[0]];
  for (const [name, body] of Object.entries(WIRE_BODIES)) {
    all.slice(1).forEach((request, i) => {
      const [before, after] = [body(all[i]), body(request)];
      assert.deepEqual(after.tools, before.tools, `${name}: tools`);
      assert.deepEqual(after.system, before.system, `${name}: system`);
      const kept = before.messages.slice(0, -1);
      assert.deepEqual(after.messages.slice(0, kept.length), kept, `${name}: history`);
      const notes = JSON.stringify(after).split('Tutor state').length - 1;
      assert.equal(notes, 1, `${name}: one state note, the current one`);
    });
    const [round1, round2] = fourth.requests.map(body);
    assert.deepEqual(round2.tools, round1.tools);
    assert.deepEqual(round2.messages.slice(0, round1.messages.length), round1.messages, name);
  }
  // A plain server gets the latest message as one string.
  const { messages: plain } = WIRE_BODIES.local(breakRequest);
  assert.match(String(plain.at(-1)?.content), /<\/tutor_state>\n\nWhat comes next\?$/);

  assert.equal(s.tutor().state.currentNodeId, 'derivatives');
  assert.equal(s.tutor().state.awaiting?.kind, 'quiz');
});

test('regenerating a tutor reply reruns the whole turn, so its card comes back as a card', async () => {
  const s = session();
  const first = await s.turn('Teach me calculus.', (_, cb) =>
    reply(cb, 'Here is a plan.', [call('propose_plan', PLAN, 'call-plan')]),
  );
  const replyId = first.message().id;
  const oldProposal = s.tutor().state.proposal!.proposalId;

  const again = await s.regenerateReply(replyId, (_, cb) =>
    reply(cb, 'A shorter plan.', [
      call('propose_plan', { ...PLAN, topics: PLAN.topics.slice(0, 1) }, 'call-plan-2'),
    ]),
  );

  assert.equal(again.requests.length, 1, 'the card still ends the turn');
  const [request] = again.requests;
  assert.ok(toolNames(request).includes('propose_plan'), 'the tools are offered again');
  const system = systemOf(request);
  assert.ok(system.startsWith(TUTOR_SYSTEM_PROMPT), 'a fresh composition, not the old snapshot');
  assert.ok(
    latestOf(request).includes('Phase: intake'),
    'composed after the old proposal was retracted',
  );
  assert.equal(
    request.messages.filter((m) => m.role === 'assistant').length,
    0,
    'the reply being replaced is not in its own history',
  );

  const message = again.message();
  assert.equal(message.id, replyId);
  assert.equal(message.content, 'A shorter plan.');
  assert.equal(message.toolRounds?.[0]?.calls[0]?.name, 'propose_plan');
  const proposal = s.tutor().state.proposal!;
  assert.notEqual(proposal.proposalId, oldProposal);
  assert.equal(proposal.messageId, replyId);
  assert.deepEqual(
    proposal.plan.nodes.map((n) => n.id),
    ['limits'],
  );
});

test('a reply still reads as working while the plan it introduced is being written', async () => {
  const s = session();
  let midway: boolean | undefined;
  const first = await s.turn('Teach me calculus.', (_, cb) => {
    cb?.onToken?.('Here is a plan.');
    // The words are out; the plan's arguments are still streaming, which
    // takes seconds with a real model.
    cb?.onToolCallDelta?.([{ index: 0, id: 'call-plan', function: { name: 'propose_plan' } }]);
    midway = toolCallInFlight(getMessagesForChat(s.store.getState(), s.chatId).at(-1)!);
    cb?.onDone?.('Here is a plan.', {
      finishReason: 'tool_calls',
      toolCalls: [call('propose_plan', PLAN, 'call-plan')],
    });
  });
  assert.equal(midway, true, 'the reply shows its live mark under the words');
  assert.equal(toolCallInFlight(first.message()), false, 'settled once the card is up');
  assert.equal(s.tutor().state.proposal?.messageId, first.message().id);
});

test('an answer whose reply is written again is marked once, on the reply that stands', async () => {
  const s = session();
  await s.turn('Teach me limits.', (_, cb) =>
    reply(cb, 'Here is a plan.', [call('propose_plan', PLAN, 'p1')]),
  );
  const proposalId = s.tutor().state.proposal!.proposalId;
  await s.store
    .getState()
    .dispatchTutor(
      s.chatId,
      { by: 'learner', type: 'approve_plan', proposalId },
      { by: 'learner' },
    );
  await s.turn('Approved the plan.', (_, cb) => reply(cb, 'What is the limit of 1/x at 2?'));
  const wrong = { result: 'wrong', line: 's1', new_mixup: 'You thought 1/x grows with x' };
  const turn = await s.turn('2', (_, cb) => reply(cb, 'Not quite.'), wrong);
  assert.equal(s.tutor().state.mastery.limits.misconceptions.length, 1);

  await s.regenerateReply(turn.message().id, (_, cb) => reply(cb, 'Try x = 2 in it.'));
  await markSettled(s.chatId);
  assert.equal(s.tutor().state.mastery.limits.misconceptions.length, 0, 'the old mark is gone');
  assert.equal(s.tutor().state.mastery.limits.evidence.length, 1, 'and one new one stands');
});
