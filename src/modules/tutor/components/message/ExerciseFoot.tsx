import type { ReactNode } from 'react';
import { StepperDots } from '@/modules/tutor/components/message/StepperDots';
import type { StepStatus } from '@/modules/tutor/components/message/shared';
import { useT } from '@/modules/tutor/i18n';

/**
 * Under the answers: the one thing to do now, always in the same place, and across from it how
 * far along this is. The dots go to any question, answered or not.
 */
export function ExerciseFoot({
  action,
  statuses,
  activeIndex,
  onSelect,
}: {
  action: ReactNode;
  /** One for each question. */
  statuses: StepStatus[];
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  const t = useT();
  return (
    <div className="exercise__foot">
      {action}
      {/* One question needs no counting and nowhere to step to. */}
      {statuses.length > 1 && (
        <div className="exercise__count">
          <span className="exercise__kicker">
            {t('quiz.question', { at: activeIndex + 1, count: statuses.length })}
          </span>
          <StepperDots statuses={statuses} activeIndex={activeIndex} onSelect={onSelect} />
        </div>
      )}
    </div>
  );
}
