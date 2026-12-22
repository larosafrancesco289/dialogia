// Module: turns/runtime/toolCallLog
// Responsibility: The tool calls shown on a reply. Each call is kept twice, in the
// message's log (`toolCalls`) and at its place among the reply's thinking and text
// (`activity`), and every change here keeps the two agreeing.

import { v4 as uuidv4 } from 'uuid';
import { getMessage, updateMessage, type TranscriptState } from '@/lib/messages/transcripts';
import type { StoreSetter } from '@/lib/agent/types';
import type { Message, MessageActivityItem, ToolCallLogEntry } from '@/lib/types';

type ReplyRef = { chatId: string; messageId: string };
type ReplyWriter = ReplyRef & { set: StoreSetter };
type ToolCallItem = Extract<MessageActivityItem, { type: 'tool_call' }>;

const isPending = (entry: { status?: string }) => entry.status === 'pending';

const changeReply = (
  { set, chatId, messageId }: ReplyWriter,
  update: (message: Message) => Message,
) => set((state) => updateMessage(state, chatId, messageId, update));

/** Applies `change` to each matching call in both places; a reply with none is left as it was. */
function changeCalls(
  reply: ReplyWriter,
  matches: (entry: ToolCallLogEntry | ToolCallItem) => boolean,
  change: <T extends ToolCallLogEntry | ToolCallItem>(entry: T) => T | undefined,
) {
  const apply = <T extends ToolCallLogEntry | ToolCallItem>(entry: T): T[] => {
    if (!matches(entry)) return [entry];
    const next = change(entry);
    return next ? [next] : [];
  };
  changeReply(reply, (message) => {
    const toolCalls = message.toolCalls ?? [];
    const activity = message.activity ?? [];
    const touched =
      toolCalls.some(matches) ||
      activity.some((item) => item.type === 'tool_call' && matches(item));
    if (!touched) return message;
    return {
      ...message,
      toolCalls: toolCalls.flatMap(apply),
      activity: activity.flatMap((item): MessageActivityItem[] =>
        item.type === 'tool_call' ? apply(item) : [item],
      ),
    };
  });
}

export function startToolCallLogEntry({
  name,
  input,
  category,
  metadata,
  ...reply
}: ReplyWriter &
  Pick<ToolCallLogEntry, 'name' | 'input' | 'category' | 'metadata'>): ToolCallLogEntry {
  const entry: ToolCallLogEntry = {
    id: uuidv4(),
    name,
    timestamp: Date.now(),
    status: 'pending',
    input,
    category,
    ...(metadata ? { metadata: { ...metadata } } : {}),
  };
  changeReply(reply, (message) => ({
    ...message,
    toolCalls: [...(message.toolCalls ?? []), entry],
    activity: [
      ...(message.activity ?? []),
      {
        ...entry,
        type: 'tool_call',
        round: typeof metadata?.round === 'number' ? metadata.round : undefined,
      },
    ],
  }));
  return entry;
}

export function updateToolCallLogEntry({
  toolCallId,
  updates,
  ...reply
}: ReplyWriter & {
  toolCallId: string;
  updates: Partial<Omit<ToolCallLogEntry, 'id' | 'name' | 'timestamp'>>;
}): void {
  const { metadata, ...rest } = updates;
  const known = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined));
  changeCalls(
    reply,
    (entry) => entry.id === toolCallId,
    (entry) => ({
      ...entry,
      ...known,
      ...(metadata ? { metadata: { ...entry.metadata, ...metadata } } : {}),
    }),
  );
}

/**
 * Drops calls announced while they streamed (still pending, their input never
 * filled in) that the scheduler then turned away. Calls that ran are settled
 * before this, so any such entry left is one nobody will finish.
 */
export function removeOrphanPendingToolCalls(reply: ReplyWriter): void {
  changeCalls(
    reply,
    (entry) => isPending(entry) && Object.keys(entry.input ?? {}).length === 0,
    () => undefined,
  );
}

/**
 * Closes every call still pending on a reply whose turn ended without running it
 * (stopped, or failed mid-loop). It would otherwise spin in the ledger forever.
 */
export function settlePendingToolCalls({ error, ...reply }: ReplyWriter & { error: string }): void {
  changeCalls(reply, isPending, (entry) => ({ ...entry, status: 'error' as const, error }));
}

export const findPendingToolCallEntry = ({
  get,
  chatId,
  messageId,
  name,
}: ReplyRef & { get: () => TranscriptState; name: string }): ToolCallLogEntry | undefined =>
  getMessage(get(), chatId, messageId)?.toolCalls?.find(
    (entry) => entry.name === name && isPending(entry),
  );
