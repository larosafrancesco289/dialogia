import { formatCost } from '@/components/message/MessageColophon';
import { formatModelLabel } from '@/lib/models';
import type { ModelDescriptor } from '@/lib/types';
import { useT } from '@/modules/tutor/i18n';
import { estimateLessonCost } from '@/modules/tutor/lib/lessonCost';

/** Roughly what a lesson costs on this model; nothing where its price is unknown. */
export function LessonCost({
  model,
  className,
}: {
  model: ModelDescriptor | undefined;
  className: string;
}) {
  const t = useT();
  const cost = estimateLessonCost(model);
  if (cost == null) return null;
  return (
    <span className={className}>
      {t('settings.lessonCost', {
        cost: formatCost(cost, 'USD'),
        model: formatModelLabel({ model }),
      })}
    </span>
  );
}
