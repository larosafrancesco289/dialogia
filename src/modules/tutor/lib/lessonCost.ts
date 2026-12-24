import type { ModelDescriptor } from '@/lib/types';

// Module: tutor/lib/lessonCost
// Responsibility: Roughly what a lesson costs on a model, so that a dearer
// tutor is no surprise on the learner's own key.

/**
 * What a lesson of 16 messages uses. Eight test lessons on Claude Sonnet 5.6 and
 * Haiku 5.5 (December 2026) cost $0.47 and $0.023 on average; this gives $0.47
 * and $0.025. A model that thinks at more length costs more than it says.
 */
const LESSON_TOKENS = { fresh: 130_000, cached: 270_000, written: 11_500 };

/** In US dollars; undefined where the price is unknown, or is nothing. */
export function estimateLessonCost(model: ModelDescriptor | undefined): number | undefined {
  const pricing = model?.pricing;
  if (pricing?.prompt == null || pricing.completion == null) return undefined;
  const { prompt, completion, inputCacheWrite, inputCacheRead } = pricing;
  const cost =
    LESSON_TOKENS.fresh * (inputCacheWrite ?? prompt) +
    LESSON_TOKENS.cached * (inputCacheRead ?? prompt) +
    LESSON_TOKENS.written * completion;
  // A router lists -1 for prices it does not know beforehand.
  return cost > 0 && prompt >= 0 && completion >= 0 ? cost : undefined;
}
