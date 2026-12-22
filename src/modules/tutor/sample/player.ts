// Module: tutor sample player
// Responsibility: playing the sample lesson into a real chat. The words come from the
// script; the plan, the quiz, the estimates and everything drawn from them are the tutor's
// own, reached through `dispatchTutor` as a model's tool calls are.

import { repository } from '@/lib/db';
import { getLocale } from '@/lib/i18n/state';
import { logger } from '@/lib/logger';
import { createAssistantMessage, createUserMessage } from '@/lib/messages/createMessage';
import {
  appendMessagesToChat,
  getMessagesForChat,
  updateMessage,
} from '@/lib/messages/transcripts';
import { notify } from '@/lib/store/notify';
import { NOTICE_SAVE_FAILED } from '@/lib/store/notices';
import type { StoreState, StoreGetter, StoreSetter } from '@/lib/store/types';
import type { Chat, Message } from '@/lib/types';
import { adjustActiveTurnCount, isChatStreaming } from '@/lib/ui/streaming';
import { confidenceOf, contestTarget } from '@/modules/tutor/engine';
import { t as tutorWord } from '@/modules/tutor/i18n';
import { LEDGER } from '@/modules/tutor/lib/ledger';
import {
  BEATS,
  aside,
  beatAfterAction,
  beatAt,
  cardAnswered,
  isOver,
  quizResult,
  type BeatId,
  type SampleReply,
} from '@/modules/tutor/sample/script';
import { sampleMessages } from '@/modules/tutor/sample/words';
import { SAMPLE_OVER, unfinishedSample } from '@/modules/tutor/store/selectors';
import { saidEstimateFelt } from '@/modules/tutor/ui/messageViews';

type SampleStore = { get: StoreGetter; set: StoreSetter };

/** A reply waits a moment and then comes quickly, a few words a frame, as a fast model's does. */
const WAIT_MS = 450;
const CHARS_PER_MS = 0.35;
const FRAME_MS = 32;

/** People who ask for less motion have each reply at once, and so do the tests. */
const unhurried = () =>
  typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const chatIn = (state: StoreState, chatId: string): Chat | undefined =>
  state.chats.find((chat) => chat.id === chatId);

const beatIn = ({ get }: SampleStore, chatId: string) => {
  const at = chatIn(get(), chatId)?.settings.features.tutor?.sample;
  return at ? beatAt(at) : undefined;
};

/**
 * One act at a time in a chat. A second click can land while the first is still being saved,
 * before the chat reads as busy, and would say the same thing twice.
 */
const acting = new Set<string>();
async function act({ get }: SampleStore, chatId: string, run: () => Promise<void>): Promise<void> {
  if (acting.has(chatId) || isChatStreaming(get().ui, chatId)) return;
  acting.add(chatId);
  try {
    await run();
  } finally {
    acting.delete(chatId);
  }
}

/** The words up to where a voice would have got, never cutting one in half. */
function upTo(text: string, chars: number): string {
  if (chars >= text.length) return text;
  const space = text.lastIndexOf(' ', chars);
  return space > 0 ? text.slice(0, space) : '';
}

/**
 * Writes one exchange: what the visitor said or did, then the tutor's answer. It is saved
 * whole at the end, with the script's new position, so a page closed halfway comes back to
 * the choice rather than to half an answer.
 */
async function exchange(
  { get, set }: SampleStore,
  chatId: string,
  {
    said,
    paragraphs,
    does = [],
    to,
    written = false,
  }: {
    said?: { content: string; ledger?: boolean };
    paragraphs: string[];
    does?: ReturnType<NonNullable<(typeof BEATS)[BeatId]['does']>>;
    to?: BeatId;
    /** It appears as if being written, rather than all at once. */
    written?: boolean;
  },
): Promise<void> {
  // Messages are kept in order of time: never the same moment as the one before.
  const previous = getMessagesForChat(get(), chatId).at(-1)?.createdAt ?? 0;
  const now = Math.max(Date.now(), previous + 1);
  const content = paragraphs.join('\n\n');
  const asked = said && createUserMessage({ chatId, createdAt: now, ...said });
  const waiting = createAssistantMessage({ chatId, content: '', createdAt: now + 1 });
  // Marked as canned once it has words: there is nothing to redo, branch from or edit.
  const answer: Message = { ...waiting, content, tutorWelcome: true };

  set((s) => ({
    ...appendMessagesToChat(s, chatId, asked ? [asked, waiting] : [waiting]),
    nonEmptyChatIds: { ...s.nonEmptyChatIds, [chatId]: true as const },
    ui: adjustActiveTurnCount(s.ui, chatId, 1),
  }));
  const show = (words: string) =>
    set((s) =>
      updateMessage(s, chatId, answer.id, (message) =>
        message.content === words ? message : { ...answer, content: words },
      ),
    );

  try {
    if (written) await pause(WAIT_MS);
    const startedAt = Date.now();
    while (written) {
      const words = upTo(content, (Date.now() - startedAt) * CHARS_PER_MS);
      if (words === content) break;
      if (!chatIn(get(), chatId)) return;
      if (words) show(words);
      await pause(FRAME_MS);
    }
    show(content);
    for (const command of does) {
      const result = await get().dispatchTutor(chatId, command, {
        by: 'tutor',
        messageId: answer.id,
      });
      if (!result.ok) logger.warn('The sample lesson could not do its part', result.error);
    }
    const chat = chatIn(get(), chatId);
    if (!chat) return;
    const { settings } = chat;
    const tutor = {
      ...settings.features.tutor,
      ...(to ? { sample: isOver(BEATS[to]) ? SAMPLE_OVER : to } : {}),
    };
    const played: Chat = {
      ...chat,
      updatedAt: Date.now(),
      settings: { ...settings, features: { ...settings.features, tutor } },
    };
    set((s) => ({ chats: s.chats.map((entry) => (entry.id === chatId ? played : entry)) }));
    await repository
      .saveChatWithMessages(played, asked ? [asked, answer] : [answer])
      .catch(() => notify(get, NOTICE_SAVE_FAILED));
  } finally {
    set((s) => ({ ui: adjustActiveTurnCount(s.ui, chatId, -1) }));
  }
}

const play = async (
  store: SampleStore,
  chatId: string,
  to: BeatId,
  said?: { content: string; ledger?: boolean },
) => {
  const { state } = await store.get().ensureTutorSession(chatId);
  const beat = BEATS[to];
  await exchange(store, chatId, {
    said,
    paragraphs: beat.says(state),
    does: beat.does?.(state),
    to,
    // The opening is there when the page is, as a tutor's greeting is.
    written: !!said && unhurried(),
  });
};

let opening: Promise<void> | undefined;

/** Opens the sample lesson: the one under way if there is one, else a new chat. */
export function openSample(store: SampleStore): Promise<void> {
  opening ??= open(store).finally(() => {
    opening = undefined;
  });
  return opening;
}

async function open(store: SampleStore): Promise<void> {
  const { get } = store;
  const under = unfinishedSample(get().chats);
  if (under) {
    get().selectChat(under.id);
    return;
  }
  await sampleMessages.load(getLocale()).catch(() => undefined);
  await get().newChat();
  const chatId = get().selectedChatId;
  if (!chatId) return;
  await get().updateChatSettings({
    features: {
      tutor: {
        enabled: true,
        sample: 'open' satisfies BeatId,
        // The script teaches one plan: a reordered one would leave it talking past the visitor.
        planEditable: false,
        learnerModelVisible: true,
        learnerModelEditable: true,
      },
      // Not something this person studied: it stays out of memory and its refreshers.
      memory: { enabled: false },
    },
  });
  await get().renameChat(chatId, tutorWord('sample.title'));
  await play(store, chatId, 'open');
}

/** The visitor chose one of the replies on offer. */
export const choose = (store: SampleStore, chatId: string, reply: SampleReply): Promise<void> =>
  act(store, chatId, async () => {
    if (reply.corrects) await correctEstimate(store, chatId, reply.corrects);
    await play(store, chatId, reply.to, { content: sampleMessages.t(reply.words) });
  });

/** What "Too high" and "Too low" do beside an estimate. */
async function correctEstimate({ get }: SampleStore, chatId: string, direction: 'up' | 'down') {
  const { state } = await get().ensureTutorSession(chatId);
  const nodeId = state.currentNodeId;
  if (!nodeId) return;
  await get().dispatchTutor(
    chatId,
    {
      by: 'learner',
      type: 'adjust_mastery',
      nodeId,
      setTo: contestTarget(confidenceOf(state, nodeId), direction),
      note: `${saidEstimateFelt(direction === 'down' ? 'high' : 'low')}.`,
    },
    { by: 'learner' },
  );
}

/**
 * The visitor did something in the interface (approved the plan, corrected the estimate),
 * told by its ledger line: the lesson goes on if that is what it was waiting for, and
 * otherwise the tutor says it was heard. A finished quiz waits for `goOn`.
 */
export const takeAction = (store: SampleStore, chatId: string, line: string): Promise<void> =>
  act(store, chatId, async () => {
    const beat = beatIn(store, chatId);
    if (!beat) return;
    const { state } = await store.get().ensureTutorSession(chatId);
    if (beat.waits?.for === 'quiz' && cardAnswered(beat, state)) return;
    const said = { content: line, ledger: true };
    const to = beatAfterAction(beat, state);
    if (to) await play(store, chatId, to, said);
    else {
      await exchange(store, chatId, { said, paragraphs: aside(beat, state), written: unhurried() });
    }
  });

/**
 * On from a card that has been answered, when the visitor says so: the last answer's
 * explanation is theirs to read first.
 */
export const goOn = (store: SampleStore, chatId: string): Promise<void> =>
  act(store, chatId, async () => {
    const beat = beatIn(store, chatId);
    if (!beat?.waits) return;
    const { state } = await store.get().ensureTutorSession(chatId);
    if (!cardAnswered(beat, state)) return;
    const { right, total } = quizResult(state);
    const line =
      beat.waits.for === 'quiz' ? LEDGER.quizFinished(right, total) : LEDGER.planApproved();
    await play(store, chatId, beat.waits.to, { content: line, ledger: true });
  });
