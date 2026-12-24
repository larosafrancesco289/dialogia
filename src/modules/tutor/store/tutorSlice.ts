// Module: tutor store slice
// Responsibility: the tutor's only state (one folded event log per chat) as the store holds
// it. What reads and writes the logs is `tutorLog`, which loads with the first chat that
// needs it: someone who never opens a lesson never loads the tutor.

import type { StoreSetter, StoreState } from '@/lib/store/types';
import type { StepResult, TutorCommand } from '@/modules/tutor/engine';
import type { TutorEvent } from '@/modules/tutor/engine/events';
import { emptyTutorState, type TutorState } from '@/modules/tutor/engine/state';
import type { TutorLog } from '@/modules/tutor/store/tutorLog';

export type TutorSession = {
  /** The chat's log in seq order. */
  events: TutorEvent[];
  /**
   * Always `fold(events)`, placed after any stored row this build could not
   * read (one a newer version wrote): its position is spent, as a retracted
   * event's is.
   */
  state: TutorState;
  /** False only for the placeholder a chat has before its first load. */
  loaded: boolean;
};

export type TutorDispatchMeta = {
  by: TutorCommand['by'];
  /** The assistant message the events belong to: the turn's reply, or the card acted on. */
  messageId?: string;
  /** The turn replies to an answer the learner typed; see `CommandContext`. */
  answering?: boolean;
};

/** The engine's step result; on success also the state the command was decided against. */
export type TutorDispatchResult =
  | (Extract<StepResult, { ok: true }> & { before: TutorState })
  | Extract<StepResult, { ok: false }>;

export type TutorSliceState = {
  tutorSessions: Record<string, TutorSession>;
};

export type TutorStoreActions = {
  /** Loads a chat's log once (importing legacy data on the first load of an empty log). */
  ensureTutorSession: (chatId: string) => Promise<TutorSession>;
  /**
   * The one way tutor state changes. Decides the command against the chat's
   * current state, appends the events in memory, then persists them. Calls
   * for one chat run one after another, so none can decide against a state
   * another is about to change.
   */
  dispatchTutor: (
    chatId: string,
    command: TutorCommand,
    meta: TutorDispatchMeta,
  ) => Promise<TutorDispatchResult>;
  /**
   * An assistant reply is being replaced or removed: what its turn did, and
   * the learner's answers to its cards, stop counting. Serialized with
   * dispatches. Resolves false when nothing belonged to it.
   */
  retractTutorReply: (chatId: string, messageId: string) => Promise<boolean>;
  /**
   * The attempt that replaced a retracted reply failed before writing
   * anything, and the old reply is back on screen: what it did counts again.
   * Resolves false when there was nothing to put back.
   */
  restoreTutorReply: (chatId: string, messageId: string) => Promise<boolean>;
  /**
   * A chat was branched: the branch inherits the log up to the branch point,
   * re-addressed to its own chat and message ids (see `branchEvents`).
   */
  branchTutorSession: (
    sourceChatId: string,
    chatId: string,
    messageIds: Record<string, string>,
  ) => Promise<void>;
  /**
   * Another tab changed the chat's stored log: a session in memory takes it,
   * after its own queued changes. A chat never loaded here loads on demand.
   */
  refreshTutorSession: (chatId: string) => Promise<void>;
  /**
   * Forgets a deleted chat's session. Its stored events go with the chat; a
   * dispatch still in flight for it writes nothing more.
   */
  dropTutorSession: (chatId: string) => void;
  /**
   * Forgets every session and anything queued for one (the database was
   * replaced by an imported backup); each chat's log loads again on demand.
   */
  resetTutorSessions: () => void;
  prepareTutorWelcomeMessage: (chatId?: string) => Promise<string | undefined>;
};

declare module '@/lib/store/stateTypes' {
  interface ModuleStoreState extends TutorSliceState {}
  interface ModuleStoreActions extends TutorStoreActions {}
}

export const EMPTY_TUTOR_SESSION: TutorSession = {
  events: [],
  state: emptyTutorState(),
  loaded: false,
};

export function createTutorSlice(
  set: StoreSetter,
  get: () => StoreState,
): TutorSliceState & TutorStoreActions {
  /** Chats deleted in this session: nothing more is loaded or written for them. */
  const dropped = new Set<string>();
  let loading: Promise<TutorLog> | undefined;
  let log: TutorLog | undefined;

  const loadLog = () =>
    (loading ??= import('@/modules/tutor/store/tutorLog').then(
      ({ createTutorLog }) => (log = createTutorLog(set, get, dropped)),
      (error) => {
        // One dropped connection must not leave the tutor broken until a reload.
        loading = undefined;
        throw error;
      },
    ));

  return {
    tutorSessions: {},

    ensureTutorSession: async (chatId) => (await loadLog()).ensureTutorSession(chatId),
    dispatchTutor: async (chatId, command, meta) =>
      (await loadLog()).dispatchTutor(chatId, command, meta),
    retractTutorReply: async (chatId, messageId) =>
      (await loadLog()).retractTutorReply(chatId, messageId),
    restoreTutorReply: async (chatId, messageId) =>
      (await loadLog()).restoreTutorReply(chatId, messageId),
    refreshTutorSession: async (chatId) => (await loadLog()).refreshTutorSession(chatId),
    branchTutorSession: async (sourceChatId, chatId, messageIds) =>
      (await loadLog()).branchTutorSession(sourceChatId, chatId, messageIds),
    prepareTutorWelcomeMessage: async (chatId) =>
      (await loadLog()).prepareTutorWelcomeMessage(chatId),

    // These two take effect at once: a log not loaded yet holds nothing to let go of.
    dropTutorSession(chatId) {
      dropped.add(chatId);
      log?.forget(chatId);
      set((s) => {
        if (!(chatId in s.tutorSessions)) return {};
        const { [chatId]: _dropped, ...tutorSessions } = s.tutorSessions;
        return { tutorSessions };
      });
    },
    resetTutorSessions() {
      dropped.clear();
      log?.forgetAll();
      set(() => ({ tutorSessions: {} }));
    },
  };
}
