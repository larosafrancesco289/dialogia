// Module: messages/search
// Responsibility: Whether a message holds the words someone is searching for, and the
// part of it that does. The same rule reads messages in memory and on disk.

import type { Message } from '@/lib/types';

/** What a search keeps of a message: enough to list it, never its files. */
export type MessageSearchRecord = Pick<Message, 'id' | 'chatId' | 'role' | 'content' | 'createdAt'>;

/** Distinct lowercase search words from what was typed. */
export const tokenizeQuery = (query: string): string[] => [
  ...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean)),
];

/**
 * The message as a search hit when it holds every one of `terms`, in its words or
 * in its files' names and text. `content` is the part to quote from: the first
 * that holds one of them.
 */
export function matchMessage(message: Message, terms: string[]): MessageSearchRecord | undefined {
  if (!terms.length || message.metadata?.hiddenFromUser || message.ledger) return undefined;
  const parts = [
    message.content,
    ...(message.attachments ?? []).flatMap((file) => [file?.name, file?.text]),
  ].filter((part): part is string => !!part?.trim());
  const lowered = parts.map((part) => part.toLowerCase());
  if (!terms.every((term) => lowered.some((part) => part.includes(term)))) return undefined;
  const quoted = lowered.findIndex((part) => terms.some((term) => part.includes(term)));
  const { id, chatId, role, createdAt } = message;
  return { id, chatId, role, createdAt, content: parts[quoted] };
}
