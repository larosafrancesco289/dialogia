// Module: tutor/lib/checklistWords
// Responsibility: a checklist line's standing and its answers in the learner's words, the same
// in the Learning Hub and under the reply that changed it.

import type { ChecklistLine, Try } from '@/modules/tutor/engine';
import { t } from '@/modules/tutor/i18n';

/** What a line needs for its words: a line as it stands, or as it stood after one reply. */
export type LineStanding = Pick<ChecklistLine, 'kind' | 'status' | 'left' | 'tries'>;

export function lineWords({ kind, status, left, tries }: LineStanding): string {
  const mixup = kind === 'mixup';
  if (status === 'shown') return t(mixup ? 'line.cleared' : 'line.shown');
  if (status === 'said') return t(mixup ? 'line.saidCleared' : 'line.said');
  if (left) return t('line.left', { count: new Set(tries.map((one) => one.turn)).size });
  if (status === 'once') return t(mixup ? 'line.onceSince' : 'line.once');
  if (mixup) return t('hub.toClearLabel');
  if (status === 'helped') return t('line.helped');
  if (status === 'partly') return t('line.partly');
  return t(status === 'not_yet' ? 'line.notYet' : 'line.unasked');
}

/** How one answer went, beside the learner's own words. */
export function tryWords({ result, helped }: Pick<Try, 'result' | 'helped'>): string {
  if (result === 'wrong') return t('quiz.notQuite');
  if (result === 'unsure') return t('answer.unsure');
  if (result === 'partly') return t('answer.partly');
  return t(helped ? 'answer.helped' : 'answer.right');
}
