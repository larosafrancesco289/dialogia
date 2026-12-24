import { useChatStore } from '@/lib/store';
import { LineMark } from '@/modules/tutor/components/LineMark';
import { lineWords } from '@/modules/tutor/lib/checklistWords';
import { asTheirIdea } from '@/modules/tutor/lib/text';
import type { MarkedLine } from '@/modules/tutor/ui/messageViews';
import { Markdown } from '@/components/Markdown';
import { useT } from '@/modules/tutor/i18n';

/**
 * What the learner's answer did to the checklist, a line each, beside the exchange that did it.
 * It says where the line stood then; pressing it opens the Learning Hub, where the line's
 * answers are and where the learner can say it is wrong.
 */
export function MarginNotes({ lines }: { lines: MarkedLine[] }) {
  const t = useT();
  const setUI = useChatStore((s) => s.setUI);
  return (
    <aside className="margin-notes" aria-label={t('margin.label')}>
      {lines.map((line) => (
        <button
          key={line.key}
          type="button"
          className="margin-note"
          title={t('hub.open')}
          onClick={() => setUI({ plan: { rightPanelOpen: true, sheetPlanOverride: null } })}
        >
          <LineMark status={line.status} />
          <span>
            <span className="margin-note__line">
              <Markdown
                inline
                content={line.kind === 'mixup' ? asTheirIdea(line.text) : line.text}
              />
            </span>{' '}
            <span className="margin-note__status">{lineWords(line)}</span>
          </span>
        </button>
      ))}
    </aside>
  );
}
