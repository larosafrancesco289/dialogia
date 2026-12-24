import { useId, useRef, useState } from 'react';
import { Markdown } from '@/components/Markdown';
import { refocusIfDropped } from '@/lib/ui/focus';
import type { ChecklistLine, LineWord, TopicChecklist } from '@/modules/tutor/engine';
import { LineMark } from '@/modules/tutor/components/LineMark';
import { lineWords, tryWords } from '@/modules/tutor/lib/checklistWords';
import { asTheirIdea } from '@/modules/tutor/lib/text';
import { useT } from '@/modules/tutor/i18n';

export type SayLine = (line: ChecklistLine, say: LineWord) => Promise<unknown>;

/**
 * A topic's checklist: what the learner is to show, and the mix-ups they have shown, each with
 * where it stands and, behind it, their own answers. A likely mix-up nobody has shown yet is
 * only counted: its words would answer the question that checks for it.
 */
export function TopicLines({
  checklist,
  askedKey,
  onSay,
}: {
  checklist: TopicChecklist;
  /** The line the question now waiting is on. */
  askedKey?: string;
  /** Absent when the learner may only read. */
  onSay?: SayLine;
}) {
  const t = useT();
  const { skills, mixups } = checklist;
  const toCheck = mixups.filter((line) => !line.noted && !line.settled).length;
  return (
    <>
      <ul className="hub-lines">
        {[...skills, ...mixups.filter((line) => line.noted)].map((line) => (
          <Line key={line.key} line={line} now={line.key === askedKey} onSay={onSay} />
        ))}
      </ul>
      {toCheck > 0 && <p className="hub-topic__note">{t('hub.mixups', { count: toCheck })}</p>}
    </>
  );
}

function Line({ line, now, onSay }: { line: ChecklistLine; now: boolean; onSay?: SayLine }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const bodyId = useId();
  const closed = line.status === 'shown' || line.status === 'said';
  const words = [
    ...(now && line.status === 'unasked' ? [] : [lineWords(line)]),
    ...(now ? [t('line.now')] : []),
  ].join(' · ');

  const say = async () => {
    if (!onSay) return;
    setBusy(true);
    try {
      await onSay(line, closed ? 'unsure' : 'known');
    } finally {
      setBusy(false);
      refocusIfDropped(() => toggle.current);
    }
  };

  return (
    <li className="hub-line">
      <LineMark status={line.status} now={now} />
      <div className="hub-line__body">
        <button
          ref={toggle}
          type="button"
          className="hub-line__row"
          aria-expanded={open}
          aria-controls={bodyId}
          disabled={!line.tries.length && !onSay}
          onClick={() => setOpen(!open)}
        >
          <span className="hub-line__text">
            <Markdown inline content={line.kind === 'mixup' ? asTheirIdea(line.text) : line.text} />
          </span>
          <span className="hub-line__status">{words}</span>
        </button>
        {open && (
          <div id={bodyId} className="hub-line__more">
            {line.tries.length > 0 && (
              <dl className="hub-answers">
                {line.tries.map((one) => (
                  <div key={one.eventId}>
                    <dt>{tryWords(one)}</dt>
                    <dd>{t('status.quoted', { name: one.quote })}</dd>
                  </div>
                ))}
              </dl>
            )}
            {onSay && (
              <button
                type="button"
                className="btn-outline btn-sm"
                disabled={busy}
                onClick={() => void say()}
              >
                {t(closed ? 'hub.notSure' : line.kind === 'mixup' ? 'hub.gotIt' : 'revise.known')}
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
