import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Repository } from '@/lib/db/repository';
import { createModelIndex } from '@/lib/models';
import { prepareSendRuntime } from '@/lib/turns/runtime';
import { createAssistantMessage, createUserMessage } from '@/lib/messages/createMessage';
import { appendMessagesToChat } from '@/lib/messages/transcripts';
import { createTestStore, createTestStoreState } from './helpers/createTestStoreState';
import { makeChat } from './helpers/makeChat';

const tutorChat = () =>
  makeChat({
    title: 'Probability',
    settings: { modelId: 'openai/gpt-6-luna', features: { tutor: { enabled: true } } },
  });

const model = (id: string) => ({
  id,
  name: id,
  context_length: 100000,
  pricing: { prompt: 1, completion: 1, currency: 'usd' },
});

test('a tutor default given as a dynamic alias runs on the model it resolves to', async () => {
  // The first model in the catalogue is an unrelated one: the old fallback
  // for "not in the catalogue" picked it.
  const models = [model('aion-labs/aion-3.5-mini'), model('anthropic/claude-fable-5.1')];
  const { state, set, get } = createTestStoreState({
    chats: [tutorChat()],
    selectedChatId: 'chat-1',
    models: models as never,
    modelIndex: createModelIndex(models as never),
    ui: {
      flags: { experimentalTutor: true },
      tutor: { defaultModelId: '~anthropic/frontier' },
    },
  });

  await prepareSendRuntime({
    set,
    get,
    repository: { saveChat: async () => {} } as unknown as Repository,
  });

  const chat = state.chats[0];
  assert.equal(chat.settings.modelId, 'anthropic/claude-fable-5.1');
  assert.equal(chat.settings.features.tutor?.defaultModelId, 'anthropic/claude-fable-5.1');
});

test('rewriting a lesson reply runs on the model the tutor default stands for', async () => {
  const sonnet = { ...model('anthropic-direct/claude-sonnet-5-6'), endpointId: 'anthropic' };
  const store = createTestStore();
  const chat = tutorChat();
  store.setState((s) => ({
    chats: [chat],
    selectedChatId: chat.id,
    models: [sonnet] as never,
    modelIndex: createModelIndex([sonnet] as never),
    ui: { ...s.ui, tutor: { ...s.ui.tutor, defaultModelId: '~dialogia/tutor' } },
    ...appendMessagesToChat(s, chat.id, [
      createUserMessage({ id: 'u1', chatId: chat.id, content: 'Hi', createdAt: 1 }),
      createAssistantMessage({ id: 'a1', chatId: chat.id, content: 'Hello', createdAt: 2 }),
    ]),
  }));

  // No key is set, so the app asks for the one this model needs, by the model's name.
  await store.getState().regenerateAssistantMessage('a1');
  assert.match(store.getState().ui.setupReason ?? '', /sonnet.5.6.*Anthropic/i);
});
