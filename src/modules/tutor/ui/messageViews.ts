// Module: tutor ui messageViews
// Responsibility: what one assistant message's tutor surfaces show, read from the event log:
// its cards, and what its events changed (checklist lines, a finished chapter).

import type { CarriedOver, LearningPlan } from '@/lib/types';
import { shortDate } from '@/lib/ui/shortDate';
import {
  apply,
  effectiveEvents,
  emptyTutorState,
  mixupKey,
  skillKey,
  topicChecklist,
  type ChecklistLine,
  type CompletionHow,
  type DiagnosticRecord,
  type IntakeRecord,
  type QuizRecord,
  type TutorEvent,
  type TutorState,
} from '@/modules/tutor/engine';
import type { TutorSession } from '@/modules/tutor/store/tutorSlice';
import { topicShown } from '@/modules/tutor/lib/topicStatus';
import { t } from '@/modules/tutor/i18n';

export type ProposalView = {
  proposalId: string;
  plan: LearningPlan;
  rationale?: string;
  /** It revises an approved plan. */
  revision: boolean;
  /** Begun by the app, because the learner went on with the lesson beside it. */
  begun?: boolean;
  status: 'pending' | 'approved' | 'declined' | 'replaced';
};

export type IntakeView = IntakeRecord;

export type MessageCards = {
  intake?: IntakeView;
  diagnostic?: DiagnosticRecord;
  quiz?: QuizRecord;
  proposal?: ProposalView;
};

function latestFor<T extends { messageId?: string; seq: number }>(
  records: Record<string, T>,
  messageId: string,
): T | undefined {
  let found: T | undefined;
  for (const record of Object.values(records)) {
    if (record.messageId === messageId && (!found || record.seq > found.seq)) found = record;
  }
  return found;
}

/**
 * The message's proposal and what became of it. A later proposal replaces it
 * when it was still waiting, or answers it when the learner asked for changes:
 * either way the card then points at the revision below.
 */
function proposalFor(events: readonly TutorEvent[], messageId: string): ProposalView | undefined {
  let view: ProposalView | undefined;
  for (const event of events) {
    if (event.type === 'plan_proposed') {
      if (event.messageId === messageId) {
        view = {
          proposalId: event.proposalId,
          plan: event.plan,
          ...(event.rationale ? { rationale: event.rationale } : {}),
          revision: event.revision,
          status: 'pending',
        };
      } else if (view?.status === 'pending' || view?.status === 'declined') {
        view = { ...view, status: 'replaced' };
      }
    } else if (event.type === 'proposal_imported' && event.messageId === messageId) {
      view = {
        proposalId: event.proposalId,
        plan: event.plan,
        ...(event.rationale ? { rationale: event.rationale } : {}),
        revision: false,
        status: event.status,
      };
    } else if (view && event.type === 'plan_approved' && event.proposalId === view.proposalId) {
      view = { ...view, status: 'approved', ...(event.by === 'learner' ? {} : { begun: true }) };
    } else if (view && event.type === 'plan_declined' && event.proposalId === view.proposalId) {
      view = { ...view, status: 'declined' };
    }
  }
  return view;
}

/** The cards an assistant message put in front of the learner, as they stand now. */
export function cardsForMessage(session: TutorSession, messageId: string): MessageCards {
  const { state } = session;
  const events = effectiveEvents(session.events);
  const cards: MessageCards = {};
  const intake = latestFor(state.intakes, messageId);
  if (intake) cards.intake = intake;
  const diagnostic = latestFor(state.diagnostics, messageId);
  if (diagnostic) cards.diagnostic = diagnostic;
  const quiz = latestFor(state.quizzes, messageId);
  if (quiz) cards.quiz = quiz;
  const proposal = proposalFor(events, messageId);
  if (proposal) cards.proposal = proposal;
  return cards;
}

/**
 * Where a topic was studied before, as the learner reads it: "You studied this in Learning
 * Bayes’ rule (27 Sep)." `title` is the source chat's, while it exists; the source topic is
 * named when it differs from `topic`, the one here.
 */
export function carriedOverWords(
  carried: CarriedOver,
  topic: string,
  title: string | undefined,
): string {
  const sameTopic = carried.topic.trim().toLowerCase() === topic.trim().toLowerCase();
  const from = !title
    ? t('carried.elsewhere', { topic: carried.topic })
    : sameTopic
      ? title
      : t('carried.inChat', { topic: carried.topic, title });
  return t('carried.plain', { from, date: shortDate(carried.studiedAt) });
}

// The engine's own record of a graded answer: `Quiz, right: "question"`. The
// tutor reads it as it is; the learner is shown it in words.
const GRADED = /^(Quiz|Diagnostic), (right|wrong): "([\s\S]*)"$/;

const isQuiz = (kind: string) => kind === 'Quiz';

// Notes the engine words for the tutor, and how the learner reads them: the
// Hub already labels a starting estimate, and speaks to the learner as "you".
// Anything else in a note is the tutor's own words, shown as written.
const FOR_LEARNER: [RegExp, () => string][] = [
  [/^Starting estimate from the diagnostic: /, () => ''],
  [/^From what the learner said before the plan$/, () => t('note.fromBefore')],
  [/^Marked as already known\.$/, () => t('note.markedKnown')],
  [/^(Learner|Student) /, () => t('note.you')],
];

/** An evidence note as the learner reads it: only lessons older than the checklist show them. */
export function readableNote(note: string): string {
  const graded = GRADED.exec(note.trim());
  if (!graded) return FOR_LEARNER.reduce((text, [from, to]) => text.replace(from, to), note);
  const [, kind, verdict, rawQuestion] = graded;
  // Notes written before cuts ended at a word still end in three dots.
  const question = rawQuestion.replace(/\.\.\.$/, '…');
  if (verdict === 'right') {
    return t(isQuiz(kind) ? 'note.quizRight' : 'note.checkRight', { question });
  }
  return t(isQuiz(kind) ? 'note.quizWrong' : 'note.checkWrong', { question });
}

/** A topic's list at a chapter break. */
type Standing = {
  shown: number;
  total: number;
  /** The skills still to show, in the plan's words. */
  left: string[];
};

/** A topic the message's events completed, and what the learner made of it at that seam. */
export type Completion = {
  nodeId: string;
  how: CompletionHow;
  /**
   * The topic's list at the seam: as it stands while the seam is open (the mark of the last
   * answer lands after the reply that closed it), and as it stood when the learner went on,
   * not today's.
   */
  standing?: Standing;
  /** The topic started after this one, once one has been. */
  nextNodeId?: string;
  /** The learner took this topic up again before anything else started. */
  reopened?: boolean;
};

/** A checklist line an answer changed, as it stood once the message's answers were marked. */
export type MarkedLine = Pick<
  ChecklistLine,
  'key' | 'kind' | 'nodeId' | 'text' | 'status' | 'left' | 'tries'
>;

export type MessageEffects = { lines: MarkedLine[]; completed?: Completion };

const effectsCache = new WeakMap<readonly TutorEvent[], Map<string, MessageEffects>>();

function standingOf(state: TutorState, nodeId: string): Standing | undefined {
  const node = state.plan?.nodes.find((n) => n.id === nodeId);
  const count = node && topicShown(state, node);
  if (!count) return undefined;
  const left = topicChecklist(state, node).skills.filter((line) => !line.settled);
  return { ...count, left: left.map((line) => line.text) };
}

/** The lines an event's mark says something about; a mix-up counts only once they have shown it. */
function touchedBy(event: TutorEvent, before: TutorState, after: TutorState): string[] {
  if (event.type === 'misconception_noted') {
    return [mixupKey({ nodeId: event.nodeId, mixupId: event.misconceptionId })];
  }
  return after.marks
    .slice(before.marks.length)
    .flatMap((mark) => [
      ...(mark.line ? [skillKey(mark.line)] : []),
      ...[...mark.shown, ...(mark.result === 'right' ? mark.tested : [])].map(mixupKey),
    ]);
}

function linesAt(state: TutorState, keys: ReadonlySet<string>): MarkedLine[] {
  return (state.plan?.nodes ?? []).flatMap((node) => {
    const { skills, mixups } = topicChecklist(state, node);
    return [...skills, ...mixups.filter((line) => line.noted)].filter((line) => keys.has(line.key));
  });
}

/**
 * Per message, what its events did: the checklist lines its answers changed, and the topic it
 * finished, with what the learner did next at that seam: the first topic started or reopened
 * after it, and the list they decided on. What happens to the topic later is not that seam's to
 * show. One replay of the (retraction-aware) log per log, shared by every message.
 */
export function effectsByMessage(events: readonly TutorEvent[]): Map<string, MessageEffects> {
  const cached = effectsCache.get(events);
  if (cached) return cached;
  const out = new Map<string, MessageEffects>();
  const touched = new Map<string, Set<string>>();
  let state = emptyTutorState();
  let awaitingNext: Completion | undefined;
  for (const event of effectiveEvents(events)) {
    const before = state;
    state = apply(state, event);
    if (awaitingNext && (event.type === 'topic_started' || event.type === 'topic_reopened')) {
      if (event.type === 'topic_reopened' && event.nodeId === awaitingNext.nodeId) {
        awaitingNext.reopened = true;
      } else {
        awaitingNext.nextNodeId = event.nodeId;
      }
      awaitingNext.standing = standingOf(before, awaitingNext.nodeId);
      awaitingNext = undefined;
    }
    const { messageId } = event;
    if (!messageId) continue;
    const keys = touchedBy(event, before, state);
    if (keys.length) {
      const all = new Set([...(touched.get(messageId) ?? []), ...keys]);
      touched.set(messageId, all);
      const { completed } = out.get(messageId) ?? {};
      out.set(messageId, { lines: linesAt(state, all), ...(completed ? { completed } : {}) });
    } else if (event.type === 'topic_completed') {
      if (awaitingNext) awaitingNext.standing = standingOf(before, awaitingNext.nodeId);
      awaitingNext = { nodeId: event.nodeId, how: event.how };
      out.set(messageId, { lines: out.get(messageId)?.lines ?? [], completed: awaitingNext });
    }
  }
  // Still open: the break asks about the list as it is now.
  if (awaitingNext) awaitingNext.standing = standingOf(state, awaitingNext.nodeId);
  effectsCache.set(events, out);
  return out;
}

/**
 * Whether a chapter break is still the learner's to answer: nothing started
 * or taken up again since, and the plan between topics. The break is live
 * only while it is also the newest message.
 */
export function seamOpen(
  completed: Completion | undefined,
  phase: TutorSession['state']['phase'],
): boolean {
  return (
    !!completed &&
    !completed.reopened &&
    !completed.nextNodeId &&
    (phase === 'interlude' || phase === 'complete')
  );
}
