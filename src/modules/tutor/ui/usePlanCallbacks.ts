import { useCallback, useMemo } from 'react';
import { shallow } from 'zustand/shallow';
import { useChatStore } from '@/lib/store';
import { NOTICE_PLAN_APPLY_FAILED, NOTICE_PLAN_CHANGES_FAILED } from '@/lib/store/notices';
import { selectMessagesForCurrentChat } from '@/lib/store/selectors';
import { MEDIA_QUERIES } from '@/lib/ui/breakpoints';
import type { LearningPlan, TopicMastery } from '@/lib/types';
import {
  type ChecklistLine,
  type LearnerCommand,
  type LineWord,
  type ShownCount,
  type TutorState,
} from '@/modules/tutor/engine';
import type { TutorDispatchResult } from '@/modules/tutor/store/tutorSlice';
import { planShown } from '@/modules/tutor/lib/topicStatus';
import { asTheirIdea } from '@/modules/tutor/lib/text';
import { LEDGER } from '@/modules/tutor/lib/ledger';
import { useLedger } from '@/modules/tutor/ui/ledger';
import { effectsByMessage, seamOpen } from '@/modules/tutor/ui/messageViews';
import { useTutorAffordances } from '@/modules/tutor/ui/useTutorFlags';
import { useTutorSession } from '@/modules/tutor/ui/useTutorSession';

type PlanProgress = { completed: number; total: number; percentComplete: number };

/** Distributes Omit over the command union, so a command is written without its actor. */
type WithoutBy<T> = T extends unknown ? Omit<T, 'by'> : never;
export type LearnerAction = WithoutBy<LearnerCommand>;

export type PlanCallbacks = {
  state: TutorState;
  learningPlan?: LearningPlan;
  mastery: Record<string, TopicMastery>;
  hasPlan: boolean;
  planProgress: PlanProgress | null;
  /** "4 of 7 shown" over the plan, when there is such a count and the learner may see it. */
  shown?: ShownCount;
  rightPanelOpen: boolean;
  rightPanelTab: 'plan' | 'progress';
  /** Runs a learner command through the engine; undefined when no chat is selected. */
  dispatch: (
    command: LearnerAction,
    messageId?: string,
  ) => Promise<TutorDispatchResult | undefined>;
  /** The chapter break's "Go on". */
  onGoOn: (nodeId: string) => Promise<void>;
  /** Revise's "Do this next". */
  onStartNext: (nodeId: string) => Promise<void>;
  /** Revise's "I know this". */
  onMarkKnown: (nodeId: string) => Promise<void>;
  onReopenTopic: (nodeId: string) => Promise<void>;
  onRequestMorePractice: (nodeId: string) => Promise<void>;
  /** "I know this" and "Not sure about this one", on a line of the checklist. */
  onSayLine: (line: ChecklistLine, say: LineWord) => Promise<void>;
  onToggleRightPanel: () => void;
  onOpenRightPanel: (tab?: 'plan' | 'progress') => void;
  onCloseRightPanel: () => void;
  /** Revise's "Discuss the plan with the tutor". */
  onRequestPlanChanges: (feedback: string) => Promise<void>;
};

/** The proposal a request for changes answers: a card's own, or whichever is waiting. */
type ProposalRef = { proposalId: string; messageId?: string };

/**
 * Asking the tutor to change the plan, from a plan card or from the Hub: one
 * path, so both leave the same quiet ledger line. A proposal still waiting is
 * declined with the feedback first, as the card's "Suggest changes" does; with
 * none waiting, the line alone asks for a revision. Resolves false when the
 * engine refused, and nothing was sent.
 */
export function useRequestPlanChanges(): (
  feedback: string,
  proposal?: ProposalRef,
) => Promise<boolean> {
  const { dispatchTutor, setNotice } = useChatStore(
    (s) => ({ dispatchTutor: s.dispatchTutor, setNotice: s.setNotice }),
    shallow,
  );
  const ledger = useLedger();
  return useCallback(
    async (feedback: string, proposal?: ProposalRef) => {
      const chatId = useChatStore.getState().selectedChatId;
      if (!chatId) return false;
      const pending = proposal ?? useChatStore.getState().tutorSessions[chatId]?.state.proposal;
      if (pending) {
        const result = await dispatchTutor(
          chatId,
          { by: 'learner', type: 'decline_plan', proposalId: pending.proposalId, feedback },
          { by: 'learner', ...(pending.messageId ? { messageId: pending.messageId } : {}) },
        );
        // The dialog has closed already: say so here.
        if (!result.ok) {
          setNotice(NOTICE_PLAN_CHANGES_FAILED);
          return false;
        }
      }
      await ledger(LEDGER.planDeclined(feedback));
      return true;
    },
    [dispatchTutor, ledger, setNotice],
  );
}

/**
 * Approving a proposal, from its card or from the Hub previewing it: one path,
 * so both open the plan the same way and leave the same ledger line. Resolves
 * false (having said so) when the engine refused.
 */
// Proposals being approved: a second click (on the card or in the Hub) lands
// before the disabled state renders, and would find the plan already approved.
const approving = new Set<string>();

export function useApprovePlan(): (proposal: ProposalRef) => Promise<boolean> {
  const { dispatchTutor, setUI, setNotice } = useChatStore(
    (s) => ({ dispatchTutor: s.dispatchTutor, setUI: s.setUI, setNotice: s.setNotice }),
    shallow,
  );
  const ledger = useLedger();
  return useCallback(
    async ({ proposalId, messageId }: ProposalRef) => {
      const chatId = useChatStore.getState().selectedChatId;
      if (!chatId || approving.has(proposalId)) return false;
      approving.add(proposalId);
      try {
        const result = await dispatchTutor(
          chatId,
          { by: 'learner', type: 'approve_plan', proposalId },
          { by: 'learner', ...(messageId ? { messageId } : {}) },
        );
        if (!result.ok) {
          setNotice(NOTICE_PLAN_APPLY_FAILED);
          return false;
        }
        // Beside the chat on a desktop the Hub opens with the plan; on a phone it
        // is a tall sheet that would cover the tutor's first question, so it
        // waits to be asked for from the header.
        const phone = window.matchMedia(MEDIA_QUERIES.mobile).matches;
        setUI({
          plan: {
            rightPanelOpen: !phone,
            rightPanelTab: 'plan',
            sheetPlanOverride: null,
            sheetOpen: false,
          },
        });
        await ledger(LEDGER.planApproved());
        return true;
      } catch {
        setNotice(NOTICE_PLAN_APPLY_FAILED);
        return false;
      } finally {
        approving.delete(proposalId);
      }
    },
    [dispatchTutor, ledger, setNotice, setUI],
  );
}

/**
 * The plan and learner model as the Hub, the header and the chapter breaks
 * read them, and the learner's controls over them. Every change is a learner
 * command through `dispatchTutor`. Quiet corrections only dispatch (the next
 * turn's state block reports them); the ones that call for the tutor's reply
 * then leave a ledger line in the transcript, which starts its turn.
 */
export function usePlanCallbacks(): PlanCallbacks {
  const { chatId, session } = useTutorSession();
  const { setUI, dispatchTutor, rightPanelOpen, rightPanelTab } = useChatStore(
    (s) => ({
      setUI: s.setUI,
      dispatchTutor: s.dispatchTutor,
      rightPanelOpen: s.ui.plan?.rightPanelOpen ?? false,
      rightPanelTab: s.ui.plan?.rightPanelTab ?? 'plan',
    }),
    shallow,
  );
  const ledger = useLedger();
  const requestPlanChanges = useRequestPlanChanges();

  const state = session.state;
  const learningPlan = state.plan;
  const planProgress = useMemo((): PlanProgress | null => {
    if (!learningPlan) return null;
    const total = learningPlan.nodes.length;
    const completed = learningPlan.nodes.filter((n) => n.status === 'completed').length;
    return { completed, total, percentComplete: total ? Math.round((completed / total) * 100) : 0 };
  }, [learningPlan]);

  const { showMastery } = useTutorAffordances();
  const shown = useMemo(() => (showMastery ? planShown(state) : undefined), [showMastery, state]);

  const dispatch = useCallback(
    async (command: LearnerAction, messageId?: string) => {
      if (!chatId) return undefined;
      return dispatchTutor(chatId, { ...command, by: 'learner' } as LearnerCommand, {
        by: 'learner',
        ...(messageId ? { messageId } : {}),
      });
    },
    [chatId, dispatchTutor],
  );

  const nameOf = useCallback(
    (nodeId: string) => learningPlan?.nodes.find((n) => n.id === nodeId)?.name ?? nodeId,
    [learningPlan],
  );

  /** Dispatches, then (only if the engine took it) leaves the ledger line. */
  const act = useCallback(
    async (command: LearnerAction & { nodeId: string }, line: (topic: string) => string) => {
      const result = await dispatch(command);
      if (result?.ok) await ledger(line(nameOf(command.nodeId)));
    },
    [dispatch, ledger, nameOf],
  );

  const onGoOn = useCallback(
    (nodeId: string) => act({ type: 'start_topic', nodeId }, LEDGER.goingOn),
    [act],
  );

  const onStartNext = useCallback(
    async (nodeId: string) => {
      setUI({ plan: { sheetOpen: false, sheetPlanOverride: null } });
      await act({ type: 'start_topic', nodeId }, LEDGER.startedTopic);
    },
    [act, setUI],
  );

  // Every change the learner makes to the plan or the learner model leaves a
  // line in the chat and gets the tutor's answer, so they can see it was heard.
  const onMarkKnown = useCallback(
    (nodeId: string) => act({ type: 'mark_known', nodeId }, LEDGER.markedKnown),
    [act],
  );

  const onReopenTopic = useCallback(
    (nodeId: string) => act({ type: 'reopen_topic', nodeId }, LEDGER.reopenedTopic),
    [act],
  );

  const onRequestMorePractice = useCallback(
    (nodeId: string) => act({ type: 'more_practice', nodeId }, LEDGER.morePractice),
    [act],
  );

  // A correction made while a chapter break is open shows on the break at once
  // and waits for the learner's choice there: a tutor turn would close it. The
  // next turn's state block reports the correction.
  const atOpenSeam = useCallback(() => {
    const store = useChatStore.getState();
    const latest = selectMessagesForCurrentChat(store).at(-1);
    const current = chatId ? store.tutorSessions[chatId] : undefined;
    if (!latest || !current) return false;
    return seamOpen(
      effectsByMessage(current.events).get(latest.id)?.completed,
      current.state.phase,
    );
  }, [chatId]);

  const onSayLine = useCallback(
    async (line: ChecklistLine, say: LineWord) => {
      const cleared = line.kind === 'mixup' && line.noted && say === 'known';
      const result = await dispatch(
        cleared
          ? {
              type: 'resolve_misconception',
              nodeId: line.nodeId,
              misconceptionId: line.ref.mixupId,
            }
          : line.kind === 'mixup'
            ? { type: 'say_line', say, ...line.ref }
            : { type: 'say_line', say, ...line.ref },
      );
      // The change stands at once; the line asks the tutor to answer it.
      if (!result?.ok || atOpenSeam()) return;
      const text = line.kind === 'mixup' ? asTheirIdea(line.text) : line.text;
      await ledger(
        cleared
          ? LEDGER.clearedUp(line.text)
          : say === 'known'
            ? LEDGER.knownLine(text)
            : LEDGER.notSure(text),
      );
    },
    [atOpenSeam, dispatch, ledger],
  );

  const onToggleRightPanel = useCallback(() => {
    if (rightPanelOpen) {
      setUI({ plan: { rightPanelOpen: false, sheetPlanOverride: null } });
      return;
    }
    setUI({ plan: { rightPanelOpen: true } });
  }, [rightPanelOpen, setUI]);

  const onOpenRightPanel = useCallback(
    (tab?: 'plan' | 'progress') => {
      setUI({
        plan: tab ? { rightPanelOpen: true, rightPanelTab: tab } : { rightPanelOpen: true },
      });
    },
    [setUI],
  );

  const onCloseRightPanel = useCallback(() => {
    setUI({ plan: { rightPanelOpen: false, sheetPlanOverride: null } });
  }, [setUI]);

  const onRequestPlanChanges = useCallback(
    async (feedback: string) => {
      if (await requestPlanChanges(feedback)) {
        setUI({ plan: { sheetOpen: false, sheetPlanOverride: null } });
      }
    },
    [requestPlanChanges, setUI],
  );

  return {
    state,
    learningPlan,
    mastery: state.mastery,
    hasPlan: !!learningPlan,
    planProgress,
    shown,
    rightPanelOpen,
    rightPanelTab,
    dispatch,
    onGoOn,
    onStartNext,
    onMarkKnown,
    onReopenTopic,
    onRequestMorePractice,
    onSayLine,
    onToggleRightPanel,
    onOpenRightPanel,
    onCloseRightPanel,
    onRequestPlanChanges,
  };
}
