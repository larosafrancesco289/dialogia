// Module: tutor engine rules
// Responsibility: every number the tutor obeys, and the one mastery update that uses them.

import type { Evidence } from '@/lib/types';

/** Every topic's estimate starts here, before any evidence. */
export const MASTERY_PRIOR = 0.3;

/** Where "I know this" puts a topic. */
export const READY = 0.8;

/** A topic carried over from another tutor chat starts no higher than this: below READY, so it is still checked here. */
export const CARRIED_MAX = 0.75;

const WEIGHT_MIN = -0.5;
const WEIGHT_MAX = 0.7;

/** Picking the right option is recognition, weaker evidence than doing it in their own words. */
export const QUIZ_WEIGHTS = { correct: 0.25, incorrect: -0.2 } as const;
// Multiple choice too, and only a placement before teaching: no more than a quiz answer.
export const DIAGNOSTIC_WEIGHTS = { correct: 0.25, incorrect: -0.2 } as const;

/** Budgets are counted from events, so they survive a reload. */
export const BUDGETS = {
  /** Per topic, counted since the topic was last reopened. */
  quizzesPerTopic: 3,
  /** Per chat. */
  diagnosticsPerSession: 2,
} as const;

export const LIMITS = {
  planNodes: { min: 1, max: 20 },
  objectives: { min: 1, max: 6 },
  mixups: { min: 0, max: 3 },
  intakeQuestions: { min: 2, max: 5 },
  intakeOptions: { min: 2, max: 6 },
  quizItems: { min: 1, max: 5 },
  diagnosticItems: { min: 3, max: 8 },
  choices: { min: 2, max: 6 },
} as const;

/** A typed answer as evidence; older logs also hold `explained` and `insight`. */
export type ObservationKind = 'explained' | 'applied' | 'insight' | 'partial' | 'struggled';

export const ANSWER_WEIGHTS = { applied: 0.3, partial: 0.1, struggled: -0.2 } as const;

/** What an answer the tutor led them to counts for: less, and nothing when only partly right. */
export const HELPED_WEIGHTS = { applied: 0.12, partial: 0, struggled: -0.2 } as const;

export type EvidenceKind =
  | 'correct_answer'
  | 'incorrect_answer'
  | ObservationKind
  // The engine taking back a reply's gain on a topic once the same reply noted a misconception on it.
  | 'misconception'
  | 'marked_known'
  // Only in older logs: asking for more practice used to cap the estimate.
  | 'more_practice'
  | 'adjusted'
  | 'placement';

const LEGACY_TYPE: Record<EvidenceKind, Evidence['type']> = {
  correct_answer: 'correct_answer',
  incorrect_answer: 'incorrect_answer',
  explained: 'insight_demonstrated',
  applied: 'correct_answer',
  insight: 'insight_demonstrated',
  partial: 'partial_answer',
  struggled: 'hint_needed',
  misconception: 'misconception_detected',
  marked_known: 'self_report',
  more_practice: 'self_report',
  adjusted: 'self_report',
  placement: 'placement',
};

/** The persisted `Evidence.type` that older surfaces understand. */
export function legacyEvidenceType(kind: EvidenceKind): Evidence['type'] {
  return LEGACY_TYPE[kind];
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function clampWeight(weight: number): number {
  return Math.min(WEIGHT_MAX, Math.max(WEIGHT_MIN, weight));
}

/**
 * The update rule (paper, eq. 1). Positive evidence closes a share of the gap
 * to 1, negative evidence removes a share of what is there, and a direct
 * placement (`setTo`) overrides both.
 */
export function applyEvidence(
  confidence: number,
  step: { weight?: number; setTo?: number },
): number {
  if (typeof step.setTo === 'number') return clamp01(step.setTo);
  const w = clampWeight(step.weight ?? 0);
  if (w > 0) return clamp01(confidence + w * (1 - confidence));
  if (w < 0) return clamp01(confidence + w * confidence);
  return confidence;
}

export function quizWeight(correct: boolean): number {
  return correct ? QUIZ_WEIGHTS.correct : QUIZ_WEIGHTS.incorrect;
}

export function diagnosticWeight(correct: boolean): number {
  return correct ? DIAGNOSTIC_WEIGHTS.correct : DIAGNOSTIC_WEIGHTS.incorrect;
}

/** "I know this": a floor at READY. It never lowers an estimate. */
export function markKnownTarget(confidence: number): number {
  return Math.max(confidence, READY);
}
