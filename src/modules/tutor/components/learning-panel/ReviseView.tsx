import { useState } from 'react';
import type { LearningPlan, LearningPlanNode } from '@/lib/types';
import type { TutorState } from '@/modules/tutor/engine';
import { statusWords, topicShown } from '@/modules/tutor/lib/topicStatus';
import { PathStep, stepState, waitingOn, type StepState } from './PlanPath';
import { Markdown } from '@/components/Markdown';
import { useT } from '@/modules/tutor/i18n';

export type PlanRevisions = {
  onSkip: (nodeId: string) => Promise<unknown> | void;
  onStartNext: (nodeId: string) => Promise<unknown> | void;
  onReopen: (nodeId: string) => Promise<unknown> | void;
  onDiscuss: () => void;
};

/**
 * Edit plan: the plan's own negotiation, and only the plan. The same path as
 * the Hub, with what the learner can change directly under each topic (skip
 * what they know, choose what comes next, take a finished one up again);
 * anything structural goes to the tutor, and the view says so, so there is
 * one answer to "the chatbot or the buttons?". The counts stay, as in the Hub.
 */
export function ReviseView({
  plan,
  state,
  revisions,
}: {
  plan: LearningPlan;
  /** Absent when the learner model is hidden. */
  state?: TutorState;
  revisions: PlanRevisions;
}) {
  const t = useT();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (nodeId: string, fn: () => Promise<unknown> | void) => {
    setBusy(nodeId);
    try {
      await fn();
    } finally {
      setBusy(null);
      setConfirming(null);
    }
  };

  return (
    <div className="hub-contents">
      <ol className="hub-path">
        {plan.nodes.map((node, index) => (
          <ReviseItem
            key={node.id}
            node={node}
            number={index + 1}
            step={stepState(plan, node)}
            waiting={waitingOn(plan, node)}
            state={state}
            busy={busy === node.id}
            confirming={confirming === node.id}
            onConfirm={() => setConfirming(node.id)}
            onCancel={() => setConfirming(null)}
            onSkip={() => void run(node.id, () => revisions.onSkip(node.id))}
            onStartNext={() => void run(node.id, () => revisions.onStartNext(node.id))}
            onReopen={() => void run(node.id, () => revisions.onReopen(node.id))}
          />
        ))}
      </ol>

      <div className="hub-revise__discuss">
        <p>{t('revise.hint')}</p>
        <button type="button" className="btn-outline btn-sm" onClick={revisions.onDiscuss}>
          {t('revise.ask')}
        </button>
      </div>
    </div>
  );
}

function ReviseItem({
  node,
  number,
  step,
  waiting,
  state,
  busy,
  confirming,
  onConfirm,
  onCancel,
  onSkip,
  onStartNext,
  onReopen,
}: {
  node: LearningPlanNode;
  number: number;
  step: StepState;
  waiting: string[];
  state?: TutorState;
  busy: boolean;
  confirming: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onSkip: () => void;
  onStartNext: () => void;
  onReopen: () => void;
}) {
  const t = useT();
  const count = state && topicShown(state, node);

  return (
    <PathStep state={step} number={number}>
      <div className="hub-path__row is-static">
        <span className="hub-path__name">
          <Markdown inline content={node.name} />
        </span>
        {count && (
          <span className="hub-path__count">
            {t('hub.count', { shown: count.shown, count: count.total })}
          </span>
        )}
        <span className="hub-path__sub">
          <span className="hub-path__status">
            <Markdown inline content={statusWords(step, false, waiting, node.completedHow)} />
          </span>
        </span>
      </div>

      {confirming ? (
        <div className="hub-revise__actions">
          <span className="hub-revise__ask">{t('revise.confirm')}</span>
          <button type="button" className="btn-outline btn-sm" disabled={busy} onClick={onSkip}>
            {t('revise.skip')}
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={onCancel}>
            {t('common.cancel')}
          </button>
        </div>
      ) : (
        <div className="hub-revise__actions">
          {step === 'ready' && (
            <button
              type="button"
              className="btn-outline btn-sm"
              disabled={busy}
              onClick={onStartNext}
            >
              {t('revise.next')}
            </button>
          )}
          {(step === 'ready' || step === 'current') && (
            <button
              type="button"
              className="btn-outline btn-sm"
              disabled={busy}
              onClick={onConfirm}
            >
              {t('revise.known')}
            </button>
          )}
          {step === 'done' && (
            <button type="button" className="btn-outline btn-sm" disabled={busy} onClick={onReopen}>
              {t('revise.reopen')}
            </button>
          )}
        </div>
      )}
    </PathStep>
  );
}
