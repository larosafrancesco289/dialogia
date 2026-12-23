import { useT } from '@/modules/tutor/i18n';

/**
 * "Seems wrong? Too high / Too low": the learner's answer to an estimate, the same in the
 * Learning Hub and under the reply that moved it. The pair wraps as one: never "Too high" on
 * a line and "Too low" alone below.
 */
export function EstimateChoices({
  busy,
  onSay,
}: {
  busy: boolean;
  onSay: (direction: 'up' | 'down') => void;
}) {
  const t = useT();
  return (
    <div className="estimate">
      <span>{t('hub.seemsWrong')}</span>
      <span className="estimate__choices" role="group" aria-label={t('hub.correct')}>
        <button
          type="button"
          className="btn-outline btn-sm"
          disabled={busy}
          onClick={() => onSay('down')}
        >
          {t('hub.tooHigh')}
        </button>
        <button
          type="button"
          className="btn-outline btn-sm"
          disabled={busy}
          onClick={() => onSay('up')}
        >
          {t('hub.tooLow')}
        </button>
      </span>
    </div>
  );
}
