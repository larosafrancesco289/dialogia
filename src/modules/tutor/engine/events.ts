// Module: tutor engine events
// Responsibility: the append-only facts a tutor session is folded from.

import type { CarriedOver, EvidenceSource, LearnerModel, LearningPlan } from '@/lib/types';
import type { EvidenceKind } from '@/modules/tutor/engine/rules';

export type EventActor = 'tutor' | 'learner' | 'system';

export type EventBase = {
  id: string;
  chatId: string;
  /** Position in the chat's log, from 1. */
  seq: number;
  at: number;
  by: EventActor;
  /** The assistant message the event belongs to: the turn that produced it, or the card acted on. */
  messageId?: string;
};

export type IntakeOption = { label: string; description?: string };

export type IntakeQuestion = {
  id: string;
  question: string;
  category?: string;
  allowMultiple?: boolean;
  options: IntakeOption[];
};

/** Items carry their answer key. It stays in the log and never goes back to the model. */
export type QuizItem = {
  id: string;
  question: string;
  choices: string[];
  correct: number;
  explanation?: string;
  /** The objective of the quiz's topic it tests. */
  objective?: string;
};

/** Legacy diagnostics may lack a key; such items are shown but not scored. */
export type DiagnosticItem = Omit<QuizItem, 'correct'> & { correct?: number; nodeId?: string };

/** One of a topic's objectives, by its words: a revision that keeps them keeps what was shown. */
export type LineRef = { nodeId: string; objective: string };
/** A mix-up on a topic: one the plan expects, or a misconception already noted, by the same id. */
export type MixupRef = { nodeId: string; mixupId: string };

/** One of the learner's answers, marked. */
export type AnswerMark = {
  eventId: string;
  at: number;
  /** What it was answered in: the reply that followed it, or the card. */
  turn: string;
  /** The topic in progress when they answered. */
  nodeId?: string;
  /** The skill it tested, when it is on the list. */
  line?: LineRef;
  /** `unsure`: they said they didn't know, or asked to be shown. */
  result: 'right' | 'partly' | 'wrong' | 'unsure';
  /** The tutor's message had given the move away. */
  helped: boolean;
  /** Their answer, in their words. */
  quote: string;
  /** Mix-ups the question would have caught. */
  tested: MixupRef[];
  /** Mix-ups the answer showed. */
  shown: MixupRef[];
};

export type LineWord = 'known' | 'unsure';

export type CompletionHow = 'mastered' | 'known' | 'skipped';

export type CardKind = 'intake' | 'diagnostic' | 'quiz';

export type EvidenceRef = {
  quizId?: string;
  diagnosticId?: string;
  itemId?: string;
  /** On a take-back (kind `misconception`): the evidence whose gain it takes back. */
  eventId?: string;
};

/** A proposal's starting estimate for a topic, applied as evidence when the plan is approved. */
export type StartingEstimate = { value: number; reason: string };

/**
 * A proposal's topic that continues a topic of another tutor chat. Its
 * estimate there is read when the plan is approved, and stored then.
 */
export type CarrySource = { chatId: string; nodeId: string; topic: string };

type Payloads = {
  /**
   * One-time import of pre-rebuild state. It belongs to no reply, so no
   * retraction reaches it; a proposal still pending at import comes back as a
   * `plan_proposed` on its own message.
   */
  legacy_imported: { plan?: LearningPlan; learnerModel?: LearnerModel };
  intake_asked: { intakeId: string; title?: string; questions: IntakeQuestion[] };
  /** Keyed by question id; each value holds chosen labels and any typed answer. */
  intake_answered: { intakeId: string; responses: Record<string, string[]> };
  diagnostic_given: { diagnosticId: string; topic: string; items: DiagnosticItem[] };
  diagnostic_answered: { diagnosticId: string; answers: Record<string, number> };
  plan_proposed: {
    proposalId: string;
    plan: LearningPlan;
    rationale?: string;
    revision: boolean;
    /** By topic id; only topics that start with no evidence of their own take theirs. */
    startingEstimates?: Record<string, StartingEstimate>;
    /** By topic id; a topic carried over takes no starting estimate. */
    carriedOver?: Record<string, CarrySource>;
  };
  plan_approved: { proposalId: string };
  plan_declined: { proposalId: string; feedback?: string };
  topic_started: { nodeId: string };
  topic_completed: { nodeId: string; how: CompletionHow; note?: string };
  topic_reopened: { nodeId: string };
  quiz_given: {
    quizId: string;
    nodeId: string;
    title?: string;
    items: QuizItem[];
    /**
     * A refresher on a topic already studied, not the one in progress: its
     * answers count toward the topic, which keeps its status, and it does not
     * spend the topic's quiz budget.
     */
    review?: true;
  };
  quiz_answered: { quizId: string; itemId: string; choice: number; correct: boolean };
  /** A typed answer, marked by a request of its own after the tutor's reply to it. */
  answer_marked: Pick<
    AnswerMark,
    'nodeId' | 'line' | 'result' | 'helped' | 'quote' | 'tested' | 'shown'
  >;
  /** "I know this" and "Not sure about this one", on one line of the checklist. */
  line_said: { nodeId: string; say: LineWord } & (
    | { objective: string; mixupId?: undefined }
    | { mixupId: string; objective?: undefined }
  );
  evidence_recorded: {
    nodeId: string;
    source: EvidenceSource;
    kind: EvidenceKind;
    weight?: number;
    setTo?: number;
    note: string;
    /** The tutor's message just before told them the move they made. */
    helped?: boolean;
    ref?: EvidenceRef;
    /** A starting point from another tutor chat, with what was read there, so replay needs nothing else. */
    carriedOver?: CarriedOver;
  };
  misconception_noted: {
    nodeId: string;
    misconceptionId: string;
    description: string;
    /**
     * `earlier_answer`: shown by an answer before the one this reply responds
     * to, already recorded as a mistake, so the reply's own evidence on the
     * topic stands. Absent (every older event): shown by the answer the reply
     * responds to, which then earns nothing on the topic.
     */
    shownBy?: 'earlier_answer';
  };
  misconception_resolved: { nodeId: string; misconceptionId: string; note?: string };
  review_flagged: { nodeId: string; flagged: boolean };
  /** The learner closed a card without finishing it. */
  card_dismissed: { card: CardKind; cardId: string };
  /**
   * An assistant reply was replaced (regenerated) or removed. Every earlier
   * event carrying its message id stops counting: the tutor's own events of
   * that turn, and the learner's answers to its cards. Only `fold` honours
   * this; see `effectiveEvents`.
   */
  reply_retracted: { replyId: string };
  /**
   * A proposal from before the event log that the learner had already
   * answered (or that a later one replaced). History only: it lets an old
   * transcript render its plan card, and changes no state.
   */
  proposal_imported: {
    proposalId: string;
    plan: LearningPlan;
    rationale?: string;
    status: 'approved' | 'declined' | 'replaced';
  };
};

export type TutorEventType = keyof Payloads;

export type TutorEventOf<T extends TutorEventType> = EventBase & { type: T } & Payloads[T];

export type TutorEvent = { [K in TutorEventType]: TutorEventOf<K> }[TutorEventType];

/** An event before the log stamps it: what `decide` builds for each fact. */
export type TutorEventDraft = {
  [K in TutorEventType]: { type: K } & Payloads[K];
}[TutorEventType];
