// Module: tutor/lib/topicStatus
// Responsibility: How a plan topic's standing is put into words and counts, the
// same in the Learning Hub and in memory's Learning folder.

import type { LearningPlanNode } from '@/lib/types';
import { formatList } from '@/lib/i18n/format';
import { t } from '@/modules/tutor/i18n';
import type { StepState } from '@/modules/tutor/components/learning-panel/PlanPath';
import {
  planShownCount,
  shownCount,
  topicChecklist,
  type ShownCount,
  type TutorState,
} from '@/modules/tutor/engine';

/** Whether the topic's list was ever used: an answer marked on it, or the learner's word given. */
export function wasMarked(state: TutorState, node: LearningPlanNode): boolean {
  const { skills } = topicChecklist(state, node);
  return (
    state.marks.some(
      ({ line, shown, tested }) =>
        line?.nodeId === node.id || [...shown, ...tested].some((ref) => ref.nodeId === node.id),
    ) || skills.some((line) => state.lineWords[line.key] !== undefined)
  );
}

/**
 * "2 of 3", if the topic has a count to show. One finished with no answer marked (before the
 * checklist existed, or on the learner's word) has none: "0 of 3" would say they failed it.
 */
export function topicShown(state: TutorState, node: LearningPlanNode): ShownCount | undefined {
  if (!node.objectives.length) return undefined;
  if (node.status === 'completed' && !wasMarked(state, node)) return undefined;
  return shownCount(state, node);
}

/** The same over the plan; none while a finished topic has no count to add. */
export function planShown(state: TutorState): ShownCount | undefined {
  const nodes = state.plan?.nodes ?? [];
  if (!nodes.length || nodes.some((node) => !topicShown(state, node))) return undefined;
  return planShownCount(state);
}

/**
 * `waiting` leaves out the topic just before, which goes without saying. A
 * topic closed before it was shown ("skipped": the learner moved on) is left
 * for now: "Done" would claim what they never showed, and "Skipped" read to
 * learners who had worked it as if they had not.
 */
export function statusWords(
  state: StepState,
  upNext: boolean,
  waiting: string[],
  how?: LearningPlanNode['completedHow'],
): string {
  if (state === 'done') return t(how === 'skipped' ? 'status.skipped' : 'status.done');
  if (state === 'current') return t('status.inProgress');
  if (state === 'locked' && waiting.length) {
    return t('status.startsAfter', {
      topics: formatList(waiting.map((name) => t('status.quoted', { name }))),
    });
  }
  return t(upNext ? 'status.upNext' : 'status.notStarted');
}
