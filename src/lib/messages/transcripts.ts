// Module: messages/transcripts
// Responsibility: The messages in memory, one immutable list per chat, in reading order.
// A change copies only the list it touches, so writing a reply costs the same whether
// the person has ten saved messages or a hundred thousand. Every change is a patch for
// the store's `set`, safe to spread beside others; one that changes nothing is empty.

import type { Message } from '@/lib/types';
import { sortMessages } from '@/lib/messages/ordering';

export type TranscriptState = { messagesByChatId: Record<string, Message[]> };

const NO_MESSAGES: Message[] = [];

export const getMessagesForChat = (state: TranscriptState, chatId: string): Message[] =>
  state.messagesByChatId[chatId] ?? NO_MESSAGES;

/** Looked for from the end, where replies are written. */
function indexOfMessage(messages: Message[], messageId: string): number {
  for (let i = messages.length - 1; i >= 0; i -= 1) if (messages[i].id === messageId) return i;
  return -1;
}

export function getMessage(
  state: TranscriptState,
  chatId: string,
  messageId: string,
): Message | undefined {
  const messages = getMessagesForChat(state, chatId);
  return messages[indexOfMessage(messages, messageId)];
}

/** For a caller that has only the id: looks through every chat in memory. */
export function findMessage(state: TranscriptState, messageId: string): Message | undefined {
  for (const messages of Object.values(state.messagesByChatId)) {
    const index = indexOfMessage(messages, messageId);
    if (index >= 0) return messages[index];
  }
  return undefined;
}

const withList = <S extends TranscriptState>(state: S, chatId: string, messages: Message[]) =>
  ({ messagesByChatId: { ...state.messagesByChatId, [chatId]: messages } }) as Partial<S>;

export const setMessagesForChat = <S extends TranscriptState>(
  state: S,
  chatId: string,
  messages: Message[],
): Partial<S> => withList(state, chatId, sortMessages(messages));

/** Adds messages in their place; one already there is replaced, never doubled. */
export function appendMessagesToChat<S extends TranscriptState>(
  state: S,
  chatId: string,
  messages: Message[],
): Partial<S> {
  if (!messages.length) return {};
  const byId = new Map(
    [...getMessagesForChat(state, chatId), ...messages].map((message) => [message.id, message]),
  );
  return withList(state, chatId, sortMessages([...byId.values()]));
}

export function removeChatMessages<S extends TranscriptState>(
  state: S,
  chatId: string,
): Partial<S> {
  if (!(chatId in state.messagesByChatId)) return {};
  const { [chatId]: _removed, ...messagesByChatId } = state.messagesByChatId;
  return { messagesByChatId } as Partial<S>;
}

/** Changes one message; an empty patch when it is not there or `update` left it as it was. */
export function updateMessage<S extends TranscriptState>(
  state: S,
  chatId: string,
  messageId: string,
  update: (message: Message) => Message,
): Partial<S> {
  const messages = getMessagesForChat(state, chatId);
  const index = indexOfMessage(messages, messageId);
  if (index < 0) return {};
  const next = update(messages[index]);
  if (next === messages[index]) return {};
  const list = messages.slice();
  list[index] = next;
  return withList(state, chatId, list);
}
