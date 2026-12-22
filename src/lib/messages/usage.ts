// Module: messages/usage
// Responsibility: What a saved message says was spent on it.

import type { Message, ReplyVersion } from '@/lib/types';

export type UsageRecord = Pick<Message, 'createdAt' | 'model' | 'tokensIn' | 'tokensOut' | 'usage'>;

/**
 * Whether this version of a reply cost something here. A branch's copy was paid for
 * in the chat it came from, an imported reply carries no model or tokens, and a turn
 * that failed before a word leaves none either.
 */
function wasSpentHere(reply: Message | ReplyVersion): boolean {
  if (reply.branchedFrom) return false;
  if (reply.metrics || reply.usage) return true;
  const described = !!reply.model || reply.tokensIn !== undefined || reply.tokensOut !== undefined;
  const saysSomething =
    !!reply.content?.trim() ||
    !!reply.reasoning?.trim() ||
    !!reply.toolCalls?.length ||
    !!reply.attachments?.length;
  return described && saysSomething;
}

/** One record for each version of a reply that was paid for. */
export function usageRecordsOf(message: Message): UsageRecord[] {
  if (message.role !== 'assistant' || message.tutorWelcome) return [];
  return [message, ...(message.versions ?? [])].filter(wasSpentHere).map((reply) => ({
    createdAt: Number.isFinite(reply.versionCreatedAt)
      ? reply.versionCreatedAt!
      : message.createdAt,
    model: reply.model,
    tokensIn: reply.metrics?.promptTokens ?? reply.tokensIn,
    tokensOut: reply.metrics?.completionTokens ?? reply.tokensOut,
    usage: reply.usage,
  }));
}
