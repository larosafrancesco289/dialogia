// Module: tutor engine command types
// Responsibility: the commands `decide` takes, the context it runs in, and the structured error it refuses with.

import type {
  AnswerMark,
  CardKind,
  IntakeQuestion,
  LineRef,
  LineWord,
  MixupRef,
  QuizItem,
  TutorEvent,
} from '@/modules/tutor/engine/events';
import type { TutorFlags } from '@/modules/tutor/engine/flags';
import type { PlanInput } from '@/modules/tutor/engine/plan';
import type { TutorState } from '@/modules/tutor/engine/state';

export type TutorErrorCode =
  | 'invalid_arguments'
  | 'wrong_phase'
  | 'card_open'
  | 'budget_exhausted'
  | 'not_editable'
  | 'no_plan'
  | 'invalid_plan'
  | 'no_proposal'
  | 'stale_proposal'
  | 'unknown_node'
  | 'no_current_topic'
  | 'topic_not_current'
  | 'topic_completed'
  | 'topic_not_completed'
  | 'not_studied'
  | 'already_current'
  | 'prerequisites_unmet'
  | 'not_ready'
  | 'learner_chooses'
  | 'unknown_misconception'
  | 'already_resolved'
  | 'unknown_card'
  | 'unknown_item'
  | 'card_closed'
  | 'already_answered'
  | 'incomplete_answers'
  | 'invalid_choice'
  | 'nothing_to_change'
  | 'already_recorded'
  | 'unknown_tool'
  // Raised by the store, not by `decide`: the chat is gone, or another tab won a race twice.
  | 'chat_deleted'
  | 'log_conflict';

export type TutorError = { code: TutorErrorCode; message: string; hint: string };

export type IntakeQuestionInput = Omit<IntakeQuestion, 'id'>;
export type QuizItemInput = Omit<QuizItem, 'id'>;
export type DiagnosticItemInput = QuizItemInput & { nodeId?: string };

export type TutorToolCommand =
  | { by: 'tutor'; type: 'ask_intake'; title?: string; questions: IntakeQuestionInput[] }
  | { by: 'tutor'; type: 'give_diagnostic'; topic: string; items: DiagnosticItemInput[] }
  | ({ by: 'tutor'; type: 'propose_plan'; rationale?: string } & PlanInput)
  | {
      by: 'tutor';
      type: 'give_quiz';
      title?: string;
      items: QuizItemInput[];
      /** The topic in progress when absent; another topic only as a refresher. */
      nodeId?: string;
    }
  | {
      by: 'tutor';
      type: 'complete_topic';
      nodeId?: string;
      how: 'mastered' | 'skipped';
      note?: string;
    }
  | { by: 'tutor'; type: 'start_topic'; nodeId: string };

export type LearnerCommand =
  | { by: 'learner'; type: 'answer_intake'; intakeId: string; responses: Record<string, string[]> }
  | {
      by: 'learner';
      type: 'answer_diagnostic';
      diagnosticId: string;
      answers: Record<string, number>;
    }
  | { by: 'learner'; type: 'answer_quiz_item'; quizId: string; itemId: string; choice: number }
  | { by: 'learner'; type: 'approve_plan'; proposalId: string }
  | { by: 'learner'; type: 'decline_plan'; proposalId: string; feedback?: string }
  | { by: 'learner'; type: 'start_topic'; nodeId: string }
  | { by: 'learner'; type: 'mark_known'; nodeId: string }
  | { by: 'learner'; type: 'skip_topic'; nodeId: string }
  | { by: 'learner'; type: 'reopen_topic'; nodeId: string }
  | { by: 'learner'; type: 'more_practice'; nodeId: string }
  | { by: 'learner'; type: 'resolve_misconception'; nodeId?: string; misconceptionId: string }
  | ({ by: 'learner'; type: 'say_line'; say: LineWord } & (
      | (LineRef & { mixupId?: undefined })
      | (MixupRef & { objective?: undefined })
    ))
  | { by: 'learner'; type: 'flag_review'; nodeId: string; flagged: boolean }
  | { by: 'learner'; type: 'dismiss_card'; card: CardKind; cardId: string };

/** A typed answer as the marker read it. Refs that are not in the plan are left out. */
export type MarkAnswer = {
  by: 'app';
  type: 'mark_answer';
  /** The topic in progress when they answered. */
  nodeId: string;
  line?: LineRef;
  result: AnswerMark['result'];
  helped: boolean;
  quote: string;
  tested: MixupRef[];
  shown: MixupRef[];
  /** A belief behind a wrong answer that is not on the list yet. */
  newMixup?: string;
};

/** The learner kept working beside a plan they neither approved nor declined, so the app begins it. */
export type StartPlan = { by: 'app'; type: 'start_plan'; proposalId: string };

export type AppCommand = MarkAnswer | StartPlan;

export type TutorCommand = TutorToolCommand | LearnerCommand | AppCommand;

export type TutorToolName = TutorToolCommand['type'];

export type CommandContext = {
  chatId: string;
  at: number;
  idFactory: () => string;
  flags: TutorFlags;
  /** The assistant message the resulting events belong to. */
  messageId?: string;
  /** The reply is to a typed answer, whose mark comes only after it. */
  answering?: boolean;
  /**
   * The learner's other tutor chats by chat id, those `otherChatsRead` names.
   * Outside data: what `decide` reads here goes into the events, so `fold`
   * never needs it.
   */
  otherChats?: Record<string, TutorState>;
};

export type DecideResult = { ok: true; events: TutorEvent[] } | { ok: false; error: TutorError };

export type StepResult =
  | { ok: true; events: TutorEvent[]; state: TutorState }
  | { ok: false; error: TutorError };
