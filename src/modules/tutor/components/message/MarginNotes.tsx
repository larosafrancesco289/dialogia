import { useId, useRef, useState, type ReactNode } from 'react';
import { percent } from '@/modules/tutor/engine';
import {
  marginReason,
  saidEstimateFelt,
  type MasteryChange,
  type NotedMisconception,
} from '@/modules/tutor/ui/messageViews';
import { usePlanCallbacks } from '@/modules/tutor/ui/usePlanCallbacks';
import { useTutorAffordances } from '@/modules/tutor/ui/useTutorFlags';
import { Markdown } from '@/components/Markdown';
import { asTheirIdea } from '@/modules/tutor/lib/text';
import { EstimateChoices } from '@/modules/tutor/components/EstimateChoices';
import { refocusIfDropped } from '@/lib/ui/focus';
import { CarriedOverWords } from './CarriedOverWords';
import { formatPercent } from '@/lib/i18n/format';
import { useT } from '@/modules/tutor/i18n';

/**
 * Mastery changes annotated beside the exchange that earned them, a line each.
 * The number says what moved; "Why N%" opens the evidence's own note, and with
 * it the learner's answer, "too high" or "too low". That makes the learner
 * model scrutable where it changes and negotiable without spending a turn. A
 * misconception the tutor noticed is said here too, where it happened, and not
 * only in the Hub.
 */
const pctText = (value: number) => formatPercent(percent(value) / 100);

export function MarginNotes({
  changes,
  misconceptions = [],
}: {
  changes: MasteryChange[];
  misconceptions?: NotedMisconception[];
}) {
  const t = useT();
  const { state, learningPlan, onContestMastery } = usePlanCallbacks();
  const { correctMastery } = useTutorAffordances();

  if (!changes.length && !misconceptions.length) return null;
  const nameOf = (nodeId: string) =>
    learningPlan?.nodes.find((n) => n.id === nodeId)?.name ?? nodeId;
  // A note can be answered while it is still the estimate: once anything has
  // moved it since, its numbers are history, and correcting from them would
  // move today's estimate by the wrong amount.
  const current = (nodeId: string) => state.mastery[nodeId]?.confidence;
  const unmoved = [...new Set(misconceptions.map((m) => m.nodeId))].filter(
    (nodeId) => !changes.some((change) => change.nodeId === nodeId),
  );

  return (
    <aside className="margin-notes" aria-label={t('margin.label')}>
      {changes.map((change) => (
        <ChangeNote
          key={change.nodeId}
          change={change}
          topic={nameOf(change.nodeId)}
          estimate={current(change.nodeId)}
          correctable={correctMastery}
          onContest={(direction) => onContestMastery(change.nodeId, direction)}
        >
          <ToClearUp items={misconceptions.filter((m) => m.nodeId === change.nodeId)} />
        </ChangeNote>
      ))}
      {unmoved.map((nodeId) => (
        <div key={nodeId} className="margin-note">
          <p className="margin-note__head">
            <span className="margin-note__topic">{nameOf(nodeId)}</span>
          </p>
          <ToClearUp items={misconceptions.filter((m) => m.nodeId === nodeId)} />
        </div>
      ))}
    </aside>
  );
}

/** One topic's movement: what it was and is, and behind "Why N%" the reason and the answer. */
function ChangeNote({
  change,
  topic,
  estimate,
  correctable,
  onContest,
  children,
}: {
  change: MasteryChange;
  topic: string;
  /** The topic's estimate today. */
  estimate?: number;
  correctable: boolean;
  onContest: (direction: 'up' | 'down') => Promise<unknown>;
  children: ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const bodyId = useId();
  const reason = marginReason(change.notes);
  // From the log, so the note keeps its correction after a reload.
  const corrected = change.corrected;
  const answerable = correctable && corrected == null && estimate === change.to;

  const contest = async (direction: 'up' | 'down') => {
    setBusy(true);
    try {
      await onContest(direction);
    } finally {
      setBusy(false);
      // The pair goes once it is answered.
      refocusIfDropped(() => toggle.current);
    }
  };

  return (
    <div className="margin-note">
      <p className="margin-note__head">
        <span className="margin-note__topic">{topic}</span>
        {change.carriedOver ? (
          // A carried estimate is where the topic starts here, not a gain: its reason says why.
          <span className="margin-note__delta">{pctText(change.to)}</span>
        ) : (
          <span
            className="margin-note__delta"
            aria-label={t('margin.change', { from: pctText(change.from), to: pctText(change.to) })}
          >
            {pctText(change.from)} <span aria-hidden="true">→</span> {pctText(change.to)}
          </span>
        )}
        {(reason || change.carriedOver || answerable) && (
          <button
            ref={toggle}
            type="button"
            className="margin-note__why"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => setOpen(!open)}
          >
            {t('why.title', { percent: pctText(change.to) })}
          </button>
        )}
      </p>
      {open && (
        <div id={bodyId} className="margin-note__body">
          {change.carriedOver && (
            <p className="margin-note__reason">
              <CarriedOverWords carried={change.carriedOver} setTo={change.to} topic={topic} />
            </p>
          )}
          {reason && (
            <p className="margin-note__reason">
              <Markdown inline content={reason} />
            </p>
          )}
          {answerable && (
            <EstimateChoices busy={busy} onSay={(direction) => void contest(direction)} />
          )}
        </div>
      )}
      {children}
      {corrected != null && (
        <p className="margin-note__answer">
          {saidEstimateFelt(corrected < change.to ? 'high' : 'low')}
          {estimate === corrected
            ? `. ${t('margin.now', { percent: pctText(corrected) })}`
            : ` (${pctText(corrected)}).`}
        </p>
      )}
    </div>
  );
}

function ToClearUp({ items }: { items: NotedMisconception[] }) {
  const t = useT();
  if (!items.length) return null;
  return (
    <>
      {items.map((item, i) => (
        <p key={i} className="margin-note__clear">
          <span className="margin-note__clear-label">{t('hub.toClearLabel')}</span>{' '}
          <Markdown inline content={asTheirIdea(item.description)} />
        </p>
      ))}
    </>
  );
}
