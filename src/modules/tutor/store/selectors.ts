import { chatAllowsMemory } from '@/lib/memory/notebook';
import { isTutorRuntimeEnabled } from '@/lib/policy/runtime';
import type { StoreState } from '@/lib/store/types';
import type { Chat, Message } from '@/lib/types';
import type { TutorEvent } from '@/modules/tutor/engine/events';
import { effectiveEvents } from '@/modules/tutor/engine/log';

/**
 * A tutor chat memory may show: memory lists it, and another tutor chat may
 * carry a topic over from it. One with memory switched off in its composer is neither.
 */
export const isSharedTutorChat = (chat: Chat) =>
  !!chat.settings?.features?.tutor?.enabled && chatAllowsMemory(chat);

/** The sample lesson: a tutor chat played from `sample/script.ts`, with no model in it. */
export const isSampleLesson = (state: Pick<StoreState, 'chats'>, chatId: string): boolean =>
  !!state.chats.find((chat) => chat.id === chatId)?.settings.features.tutor?.sample;

/** The sample's position once its script has run out. */
export const SAMPLE_OVER = 'over';

/** A sample under way, to go back to rather than start a second one. */
export const unfinishedSample = (chats: readonly Chat[]): Chat | undefined =>
  chats.find((chat) => {
    const at = chat.settings.features.tutor?.sample;
    return !!at && at !== SAMPLE_OVER;
  });

/** The selected chat has an approved plan in its (loaded) tutor session. */
export function hasTutorPlan(state: StoreState): boolean {
  const chatId = state.selectedChatId;
  return !!chatId && !!state.tutorSessions[chatId]?.state.plan;
}

/**
 * The chat's tutor log follows its transcript: the tutor is on for it, or its
 * (loaded) log has events. Its replies are then redone only in the latest
 * exchange, so retracting a reply never leaves a later ledger line or reply
 * describing what was taken back.
 */
export function tutorFollowsTranscript(state: StoreState, chatId: string): boolean {
  if ((state.tutorSessions[chatId]?.events.length ?? 0) > 0) return true;
  const chat = state.chats.find((c) => c.id === chatId);
  return !!chat && isTutorRuntimeEnabled(state.ui, chat);
}

const cardMessages = new WeakMap<readonly TutorEvent[], Set<string>>();

/** The ids of the replies that put a card up, once per log. */
function messagesWithCards(events: readonly TutorEvent[]): Set<string> {
  const cached = cardMessages.get(events);
  if (cached) return cached;
  const ids = new Set<string>();
  for (const event of effectiveEvents(events)) {
    if (!event.messageId) continue;
    if (
      event.type === 'intake_asked' ||
      event.type === 'diagnostic_given' ||
      event.type === 'quiz_given' ||
      event.type === 'plan_proposed' ||
      event.type === 'proposal_imported'
    ) {
      ids.add(event.messageId);
    }
  }
  cardMessages.set(events, ids);
  return ids;
}

/** A reply that put a card in front of the learner is not empty, words or not. */
export function messageCarriesTutorCard(state: StoreState, message: Message): boolean {
  if (message.role !== 'assistant') return false;
  const events = state.tutorSessions[message.chatId]?.events;
  return !!events?.length && messagesWithCards(events).has(message.id);
}
