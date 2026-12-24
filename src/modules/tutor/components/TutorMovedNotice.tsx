import { formatCost } from '@/components/message/MessageColophon';
import { DEFAULT_TUTOR_MODEL_ID } from '@/lib/constants';
import { useTutorModel } from '@/lib/hooks/useTutorModel';
import { findModelById, formatModelLabel, resolveTutorModelId } from '@/lib/models';
import { useChatStore } from '@/lib/store';
import { useT } from '@/modules/tutor/i18n';
import { estimateLessonCost } from '@/modules/tutor/lib/lessonCost';

/**
 * The tutor module's `composerNotice` slot: an update moved lessons to a dearer
 * model, said where the next message is written, with one press back. It stays
 * until the learner chooses.
 */
export function TutorMovedNotice() {
  const t = useT();
  const setUI = useChatStore((s) => s.setUI);
  const models = useChatStore((s) => s.models);
  const movedFrom = useChatStore((s) =>
    s.ui.tutor?.defaultModelId === DEFAULT_TUTOR_MODEL_ID ? s.ui.tutor.movedFrom : undefined,
  );
  const now = findModelById(models, useTutorModel().id);
  const before = movedFrom && findModelById(models, resolveTutorModelId(movedFrom, models));
  if (!now || !before) return null;
  const cost = estimateLessonCost(now);
  const costBefore = estimateLessonCost(before);
  if (cost == null || costBefore == null || cost <= costBefore) return null;

  const names = {
    model: formatModelLabel({ model: now }),
    before: formatModelLabel({ model: before }),
  };
  const choose = (defaultModelId: string) =>
    setUI({ tutor: { defaultModelId, movedFrom: undefined } });
  return (
    <div className="composer-notice" role="status">
      <p>
        {t('moved.notice', {
          ...names,
          cost: formatCost(cost, 'USD'),
          costBefore: formatCost(costBefore, 'USD'),
        })}
      </p>
      <div className="composer-notice__actions">
        <button type="button" className="btn btn-sm" onClick={() => choose(before.id)}>
          {t('moved.back', names)}
        </button>
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={() => choose(DEFAULT_TUTOR_MODEL_ID)}
        >
          {t('moved.keep', names)}
        </button>
      </div>
    </div>
  );
}
