import type { ModelDescriptor } from '@/lib/types';

// Module: tutor/lib/lessonCost
// Responsibility: Roughly what a lesson costs on a model, so that a dearer
// tutor is no surprise on the learner's own key.

/**
 * What a lesson of 16 messages uses: the average of the two test lessons on
 * Claude Sonnet 5.6 (December 2026), which cost $0.38 and $0.25. One on Haiku 5.5
 * wrote more and cost $0.026, where this gives $0.02. A model that thinks at more
 * length costs more than it says.
 */
const LESSON_TOKENS = { fresh: 49_000, cached: 511_000, written: 14_000 };

/** To the nearest half of its first digit (0.31 is 0.3, 0.036 is 0.035): few lessons were measured. */
function roughly(cost: number): number {
  const step = 10 ** Math.floor(Math.log10(cost)) / 2;
  return Number((Math.round(cost / step) * step).toPrecision(2));
}

/** In US dollars, rounded; undefined where the price is unknown, or is nothing. */
export function estimateLessonCost(model: ModelDescriptor | undefined): number | undefined {
  const pricing = model?.pricing;
  if (pricing?.prompt == null || pricing.completion == null) return undefined;
  const { prompt, completion, inputCacheWrite, inputCacheRead } = pricing;
  const cost =
    LESSON_TOKENS.fresh * (inputCacheWrite ?? prompt) +
    LESSON_TOKENS.cached * (inputCacheRead ?? prompt) +
    LESSON_TOKENS.written * completion;
  // A router lists -1 for prices it does not know beforehand.
  return cost > 0 && prompt >= 0 && completion >= 0 ? roughly(cost) : undefined;
}
