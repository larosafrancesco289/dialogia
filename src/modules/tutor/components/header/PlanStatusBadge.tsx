import { BookOpenIcon } from '@heroicons/react/24/outline';
import type { LearningPlan } from '@/lib/types';
import type { ShownCount } from '@/modules/tutor/engine';
import { useT } from '@/modules/tutor/i18n';

type PlanProgress = {
  completed: number;
  percentComplete: number;
};

export function PlanStatusBadge({
  hasPlan,
  planProgress,
  shown,
  learningPlan,
  panelOpen,
  onToggleRightPanel,
}: {
  hasPlan: boolean;
  planProgress: PlanProgress | null;
  /** Lines shown over the whole plan; without it, the topics done stand in. */
  shown?: ShownCount;
  learningPlan?: LearningPlan;
  panelOpen?: boolean;
  onToggleRightPanel: () => void;
}) {
  const t = useT();
  if (!hasPlan || !planProgress || !learningPlan) return null;

  return (
    <button
      type="button"
      className="plan-button"
      onClick={onToggleRightPanel}
      title={t(panelOpen ? 'hub.close' : 'hub.open')}
      aria-label={t(panelOpen ? 'hub.close' : 'hub.open')}
      aria-pressed={panelOpen}
    >
      <BookOpenIcon className="plan-button__icon h-5 w-5" />
      <span className="plan-button__progress">
        {shown
          ? t('hub.shown', { shown: shown.shown, count: shown.total })
          : t('hub.topicsOf', {
              done: planProgress.completed,
              count: learningPlan.nodes.length,
            })}
      </span>
    </button>
  );
}
