import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeTurn } from '@/lib/agent/compose';
import type { Message, PersistedAttachment } from '@/lib/types';
import { createModelIndex } from '@/lib/models';
import { TUTOR_SYSTEM_PROMPT } from '@/modules/tutor/agent/systemPrompt';
import { resolveTurnSettings } from '@/lib/settings/resolve';
import { deleteKey, setKey } from '@/lib/keys/store';
import { createTestStore } from './helpers/createTestStoreState';
import { makeChat } from './helpers/makeChat';

const baseChat = () =>
  makeChat({
    title: 'Algebra session',
    settings: {
      modelId: 'provider/model-alpha',
      system: 'Always respond enthusiastically.',
      generation: {
        temperature: 0.2,
        topP: 0.9,
        maxTokens: 256,
        reasoningEffort: 'none',
        reasoningTokens: 0,
      },
      features: {
        search: { enabled: true, provider: 'tavily' },
        tutor: {
          enabled: true,
          defaultModelId: 'provider/model-alpha',
          learningPlan: {
            goal: 'Master algebra fundamentals',
            generatedAt: Date.now() - 10,
            updatedAt: Date.now() - 10,
            version: 1,
            nodes: [
              {
                id: 'linear-equations',
                name: 'Linear Equations',
                description: 'Solve and graph linear equations and inequalities.',
                objectives: ['Solve linear equations', 'Interpret slope and intercept'],
                prerequisites: [],
                status: 'in_progress',
                estimatedMinutes: 45,
              },
              {
                id: 'systems',
                name: 'Systems of Equations',
                description: 'Solve systems using substitution and elimination.',
                objectives: ['Solve systems by substitution', 'Solve systems by elimination'],
                prerequisites: ['linear-equations'],
                status: 'not_started',
                estimatedMinutes: 60,
              },
            ],
          },
          planGenerated: true,
          enableLearnerModel: true,
        },
      },
    },
  });

const modelIndex = createModelIndex([
  {
    id: 'provider/model-alpha',
    name: 'Model Alpha',
    context_length: 8000,
    pricing: { prompt: 1, completion: 1, currency: 'usd' },
  },
]);

const uiWithTutor = (experimentalTutor: boolean) => {
  const ui = createTestStore().getState().ui;
  return { ...ui, flags: { ...ui.flags, experimentalTutor } };
};

test('composeTurn merges tutor and search context with plugins and tools', async () => {
  await setKey('tavily', 'tvly-test');
  const chat = baseChat();
  const store = createTestStore();
  store.setState({ chats: [chat] });
  const ui = uiWithTutor(true);
  const prior: Message[] = [
    {
      id: 'msg-user-1',
      chatId: chat.id,
      role: 'user',
      content: 'Can we revisit slope-intercept form?',
      createdAt: Date.now() - 200,
    },
  ];
  const attachments: PersistedAttachment[] = [
    {
      id: 'att-1',
      kind: 'pdf',
      mime: 'application/pdf',
      dataURL: 'data:application/pdf;base64,AAA',
      name: 'notes.pdf',
    },
  ];

  try {
    const settings = resolveTurnSettings({
      chat,
      ui,
      modelIndex: modelIndex,
      modelId: chat.settings.modelId,
    });
    const result = await composeTurn({
      chat,
      ui,
      settings,
      modelIndex: modelIndex,
      prior,
      newUser: { content: 'Here are my notes.', attachments },
      attachments,
      store: { get: store.getState, set: store.setState },
    });

    assert.equal(result.settings.tutorEnabled, true);
    assert.equal(result.settings.searchProvider, 'tavily');
    assert.equal(result.settings.searchEnabled, true);
    assert.equal(result.shouldPlan, true);
    assert.equal(result.loop, 'agent');
    assert.equal(result.settings.generation.providerSort, undefined);
    // The tutor prompt replaces the chat's base system prompt.
    assert.ok(result.systemStable?.includes(TUTOR_SYSTEM_PROMPT));
    assert.ok(!result.system?.includes('Always respond enthusiastically.'));
    // The chat's legacy plan was imported, and the state block reads from it.
    // It goes with the latest message, ahead of the words and files, never in the system prompt.
    assert.equal(result.system, result.systemStable);
    assert.ok(!result.system?.includes('Current topic: '));
    const sent = result.messages.at(-1)?.content;
    assert.ok(Array.isArray(sent));
    const [note, words, file] = sent;
    assert.ok(note.type === 'text' && note.text.startsWith('<tutor_state>\nTutor state'));
    assert.ok(note.text.includes('Current topic: Linear Equations [linear-equations]'));
    assert.deepEqual(words, { type: 'text', text: 'Here are my notes.' });
    assert.equal(file.type, 'file');
    assert.equal(result.messages.at(-2)?.content, 'Can we revisit slope-intercept form?');
    assert.equal(
      result.messagePatch?.tutorSeq,
      store.getState().tutorSessions[chat.id].state.lastSeq,
    );

    assert.ok(result.plugins && result.plugins.some((plugin) => plugin.id === 'file-parser'));
    const toolNames = (result.tools || []).map((tool) => tool.function.name);
    assert.ok(toolNames.includes('web_search'), 'expected web_search tool');
    assert.ok(toolNames.includes('give_quiz'), 'expected the teaching tools');
    assert.ok(toolNames.includes('ask_intake'), 'every tutor tool, whatever the phase');
  } finally {
    await deleteKey('tavily');
  }
});

test('before its plan, a tutor chat’s state block lists the learner’s other tutor chats', async () => {
  const earlier = { ...baseChat(), id: 'chat-algebra' };
  const chat = makeChat({
    id: 'chat-new',
    settings: { modelId: 'provider/model-alpha', features: { tutor: { enabled: true } } },
  });
  const store = createTestStore();
  store.setState({ chats: [earlier, chat] });
  const ui = uiWithTutor(true);
  const settings = resolveTurnSettings({ chat, ui, modelIndex, modelId: chat.settings.modelId });
  const result = await composeTurn({
    chat,
    ui,
    settings,
    modelIndex,
    prior: [],
    newUser: { content: 'Can we do systems of equations next?' },
    store: { get: store.getState, set: store.setState },
  });
  const sent = JSON.stringify(result.messages.at(-1)?.content);
  assert.ok(sent.includes('- [chat-algebra] Master algebra fundamentals'));
  assert.ok(sent.includes('  - Linear Equations: in progress'));
  assert.ok(!sent.includes('[chat-new]'));
});

test('composeTurn uses tool-based search when the provider has a key', async () => {
  await setKey('tavily', 'tvly-test');
  const chat = baseChat();
  const ui = uiWithTutor(false);
  const settings = resolveTurnSettings({
    chat,
    ui,
    modelIndex: modelIndex,
    modelId: chat.settings.modelId,
  });
  const result = await composeTurn({
    chat,
    ui,
    settings,
    modelIndex: modelIndex,
    prior: [],
    newUser: { content: 'Hello' },
    attachments: [],
  });

  assert.equal(result.settings.searchProvider, 'tavily');
  assert.equal(result.tools?.[0]?.function.name, 'web_search');
  assert.equal(result.tools?.[1]?.function.name, 'web_fetch');
  await deleteKey('tavily');
});

test('composeTurn degrades to native search when the provider has no key', async () => {
  const chat = baseChat();
  const ui = uiWithTutor(false);
  const settings = resolveTurnSettings({
    chat,
    ui,
    modelIndex: modelIndex,
    modelId: chat.settings.modelId,
  });
  const result = await composeTurn({
    chat,
    ui,
    settings,
    modelIndex: modelIndex,
    prior: [],
    newUser: { content: 'Hello' },
    attachments: [],
  });

  assert.equal(result.settings.searchProvider, 'openrouter');
  assert.ok(result.plugins?.some((plugin) => plugin.id === 'web'));
  assert.ok(!(result.tools || []).some((tool) => tool.function.name === 'web_search'));
  assert.equal(result.shouldPlan, false);
});
