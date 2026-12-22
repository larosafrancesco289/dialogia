import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendMessagesToChat,
  findMessage,
  getMessage,
  getMessagesForChat,
  removeChatMessages,
  setMessagesForChat,
  updateMessage,
  type TranscriptState,
} from '@/lib/messages/transcripts';
import type { Message } from '@/lib/types';

const msg = (id: string, overrides: Partial<Message> = {}): Message => ({
  id,
  chatId: 'c1',
  role: 'assistant',
  content: 'hi',
  createdAt: 1,
  ...overrides,
});
const ids = (messages: Message[] | undefined) => messages?.map((message) => message.id);

test('a chat’s messages are kept in reading order, a question before its reply', () => {
  const next = setMessagesForChat<TranscriptState>({ messagesByChatId: {} }, 'c1', [
    msg('late', { createdAt: 2 }),
    msg('reply'),
    msg('question', { role: 'user' }),
  ]);
  assert.deepEqual(ids(next.messagesByChatId?.c1), ['question', 'reply', 'late']);
});

test('appending puts a message in its place and never doubles one', () => {
  const state = { messagesByChatId: { c1: [msg('m1', { createdAt: 2 })] } };
  const earlier = msg('m0', { role: 'user' });
  const once = { ...state, ...appendMessagesToChat(state, 'c1', [earlier]) };
  const twice = { ...once, ...appendMessagesToChat(once, 'c1', [{ ...earlier, content: 'new' }]) };
  assert.deepEqual(ids(twice.messagesByChatId.c1), ['m0', 'm1']);
  assert.equal(getMessage(twice, 'c1', 'm0')?.content, 'new');
});

test('a message is found by its chat, or by its id alone', () => {
  const state = { messagesByChatId: { c1: [msg('a')], c2: [msg('b', { chatId: 'c2' })] } };
  assert.equal(getMessage(state, 'c2', 'b')?.id, 'b');
  assert.equal(getMessage(state, 'c1', 'b'), undefined);
  assert.equal(findMessage(state, 'b')?.chatId, 'c2');
  assert.equal(findMessage(state, 'gone'), undefined);
});

test('updating a message copies its own chat and leaves every other list alone', () => {
  const state = {
    messagesByChatId: { c1: [msg('a'), msg('b')], c2: [msg('other', { chatId: 'c2' })] },
  };
  const next = updateMessage(state, 'c1', 'b', (m) => ({ ...m, content: 'updated' }));
  assert.equal(next.messagesByChatId?.c1[1].content, 'updated');
  assert.equal(next.messagesByChatId?.c1[0], state.messagesByChatId.c1[0]);
  assert.equal(next.messagesByChatId?.c2, state.messagesByChatId.c2);
  assert.equal(state.messagesByChatId.c1[1].content, 'hi');
});

test('a change that changes nothing is an empty patch, safe to spread beside others', () => {
  const state = { messagesByChatId: { c1: [msg('a')] } };
  const edit = (m: Message) => ({ ...m, content: 'next' });
  assert.deepEqual(
    updateMessage(state, 'c1', 'a', (m) => m),
    {},
  );
  assert.deepEqual(updateMessage(state, 'c1', 'missing', edit), {});
  assert.deepEqual(updateMessage(state, 'c2', 'a', edit), {});
  assert.deepEqual(removeChatMessages(state, 'c2'), {});
  assert.deepEqual(appendMessagesToChat(state, 'c1', []), {});
});

test('removing a chat’s messages forgets the chat', () => {
  const state = { messagesByChatId: { c1: [msg('a')], c2: [msg('b', { chatId: 'c2' })] } };
  const next = { ...state, ...removeChatMessages(state, 'c1') };
  assert.deepEqual(Object.keys(next.messagesByChatId), ['c2']);
  assert.deepEqual(getMessagesForChat(next, 'c1'), []);
});
