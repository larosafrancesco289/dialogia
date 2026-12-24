import { useEffect, useState } from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import type { LearningPlan, LearningPlanNode, TopicMastery } from '@/lib/types';
import {
  goalIn,
  goalLine,
  nextMove,
  nextReadyNode,
  topicChecklist,
  type TutorState,
} from '@/modules/tutor/engine';
import type { TutorAffordances } from '@/modules/tutor/ui/useTutorFlags';
import { readableNote } from '@/modules/tutor/ui/messageViews';
import { formatList } from '@/lib/i18n/format';
import { useT } from '@/modules/tutor/i18n';
import { PathStep, stepState, waitingOn, type StepState } from './PlanPath';
import { statusWords, topicShown, wasMarked } from '@/modules/tutor/lib/topicStatus';
import { lineWords } from '@/modules/tutor/lib/checklistWords';
import { Markdown } from '@/components/Markdown';
import { CarriedOverWords } from '@/modules/tutor/components/message/CarriedOverWords';
import { RefresherBox, type RefresherTopic } from './Refreshers';
import { TopicLines, type SayLine } from './TopicLines';

export type ContentsRefreshers = {
  topics: RefresherTopic[];
  now: number;
  onReview: () => Promise<unknown>;
};

/**
 * The Learning Hub at rest: the plan as a path, with each topic's checklist on it. What the
 * learner came for stands at the top until its topic is in hand. Every topic says where it
 * stands and how many of its lines are shown; the topic in hand stands open, the others are a
 * press away. Changing the plan lives in Edit plan.
 */
export function ContentsView({
  plan,
  state,
  preview,
  refreshers,
  affordances,
  onSayLine,
}: {
  plan: LearningPlan;
  state: TutorState;
  /** The plan is a proposal: there is nothing to say about it yet but what it holds. */
  preview: boolean;
  /** Topics studied a while ago that are due for a refresher. */
  refreshers?: ContentsRefreshers;
  affordances: TutorAffordances;
  onSayLine: SayLine;
}) {
  const t = useT();
  const currentId = plan.nodes.find((n) => n.status === 'in_progress')?.id ?? null;
  const [openId, setOpenId] = useState<string | null>(currentId);
  // When the plan moves on, the open topic follows it.
  useEffect(() => setOpenId(currentId), [currentId]);

  const done = plan.nodes.filter((n) => n.status === 'completed').length;
  const upNextId = nextReadyNode(plan)?.id;
  const hours = plan.metadata?.estimatedHours;
  const due = new Set(refreshers?.topics.map((topic) => topic.id));
  const move = preview ? undefined : nextMove(state);
  const askedKey = move?.kind === 'ask' ? move.line.key : undefined;

  return (
    <div className="hub-contents">
      <div className="hub-contents__intro">
        {plan.goal && (
          <p className="hub-contents__goal">
            <Markdown inline content={plan.goal} />
          </p>
        )}
        <p className="hub-contents__meta">
          {t('hub.topicsDone', { done, count: plan.nodes.length })}
          {hours != null ? ` · ${t('hub.hours', { count: hours })}` : ''}
        </p>
      </div>

      {affordances.showMastery && !preview && <GoalNote state={state} />}

      {refreshers && refreshers.topics.length > 0 && (
        <div className="hub-refresh">
          <p className="hub-label">{t('review.title')}</p>
          <p className="hub-refresh__hint">{t('review.hint')}</p>
          <RefresherBox {...refreshers} />
        </div>
      )}

      <ol className="hub-path">
        {plan.nodes.map((node, index) => (
          <ContentsItem
            key={node.id}
            node={node}
            number={index + 1}
            step={stepState(plan, node)}
            upNext={node.id === upNextId}
            due={due.has(node.id)}
            waiting={waitingOn(plan, node)}
            state={state}
            askedKey={askedKey}
            affordances={affordances}
            onSayLine={onSayLine}
            open={openId === node.id}
            onToggle={() => setOpenId((prev) => (prev === node.id ? null : node.id))}
          />
        ))}
      </ol>

      {affordances.showMastery && (
        <p className="hub-contents__hint">
          {t(affordances.correctMastery ? 'hub.hintCorrect' : 'hub.hint')}
        </p>
      )}
    </div>
  );
}

/** What they came for, and when it comes, while the topic in hand is another. */
function GoalNote({ state }: { state: TutorState }) {
  const t = useT();
  const goal = goalLine(state);
  if (!goal || !state.currentNodeId || goal.nodeId === state.currentNodeId) return null;
  const left = goalIn(state);
  return (
    <div className="hub-goal">
      <p className="hub-label">{t('hub.goal')}</p>
      <p className="hub-goal__text">
        <Markdown inline content={goal.text} />
      </p>
      <p className="hub-goal__when">
        {left == null
          ? lineWords(goal)
          : left === 0
            ? t('hub.goalNext')
            : t('hub.goalIn', { count: left })}
      </p>
    </div>
  );
}

function ContentsItem({
  node,
  number,
  step,
  upNext,
  due,
  waiting,
  state,
  askedKey,
  affordances,
  onSayLine,
  open,
  onToggle,
}: {
  node: LearningPlanNode;
  number: number;
  step: StepState;
  upNext: boolean;
  due: boolean;
  waiting: string[];
  state: TutorState;
  askedKey?: string;
  affordances: TutorAffordances;
  onSayLine: SayLine;
  open: boolean;
  onToggle: () => void;
}) {
  const t = useT();
  const { showMastery } = affordances;
  const checklist = topicChecklist(state, node);
  const count = showMastery ? topicShown(state, node) : undefined;
  const toClear =
    showMastery && !open ? checklist.mixups.filter((m) => m.noted && !m.settled).length : 0;

  return (
    <PathStep
      state={step}
      number={number}
      className={`${wasMarked(state, node) ? '' : 'is-untouched'}${open ? ' is-open' : ''}`}
    >
      <button type="button" className="hub-path__row" aria-expanded={open} onClick={onToggle}>
        <span className="hub-path__name">
          <Markdown inline content={node.name} />
        </span>
        <span className="hub-path__end">
          {count && (
            <span
              className="hub-path__count"
              aria-label={t('hub.shown', { shown: count.shown, count: count.total })}
            >
              {t('hub.count', { shown: count.shown, count: count.total })}
            </span>
          )}
          <ChevronDownIcon className="hub-path__chevron" aria-hidden="true" />
        </span>
        <span className="hub-path__sub">
          <span className="hub-path__status">
            <Markdown inline content={statusWords(step, upNext, waiting, node.completedHow)} />
            {due && (
              <>
                {' · '}
                <span className="hub-path__due">{t('status.due')}</span>
              </>
            )}
            {toClear > 0 && (
              <>
                {' · '}
                <span className="hub-path__warn">{t('hub.toClear', { count: toClear })}</span>
              </>
            )}
          </span>
        </span>
      </button>

      {open && (
        <div className="hub-topic">
          {node.description && (
            <p className="hub-topic__desc">
              <Markdown inline content={node.description} />
            </p>
          )}
          {showMastery ? (
            <TopicLines
              checklist={checklist}
              askedKey={askedKey}
              onSay={affordances.correctMastery ? onSayLine : undefined}
            />
          ) : (
            node.objectives.length > 0 && (
              <div>
                <p className="hub-label">{t('hub.objectives')}</p>
                <ul className="hub-topic__objectives">
                  {node.objectives.map((objective, i) => (
                    <li key={i}>
                      <Markdown inline content={objective} />
                    </li>
                  ))}
                </ul>
              </div>
            )
          )}
          {showMastery && <Before node={node} state={state} mastery={state.mastery[node.id]} />}

          {step === 'locked' && waiting.length > 0 && (
            <p className="hub-topic__note">
              <Markdown inline content={t('hub.startsOnce', { topics: formatList(waiting) })} />
            </p>
          )}
        </div>
      )}
    </PathStep>
  );
}

/**
 * What is known of the topic from outside the checklist: the tutor chat it carries on from, and
 * the notes of a lesson older than the checklist, which ticked nothing.
 */
function Before({
  node,
  state,
  mastery,
}: {
  node: LearningPlanNode;
  state: TutorState;
  mastery?: TopicMastery;
}) {
  const t = useT();
  const evidence = mastery?.evidence ?? [];
  const carried = evidence.find((entry) => entry.carriedOver)?.carriedOver;
  const notes = wasMarked(state, node)
    ? []
    : evidence.filter((entry) => !entry.carriedOver && entry.details);
  if (!carried && !notes.length) return null;
  return (
    <div>
      {carried && (
        <p className="hub-topic__note">
          <CarriedOverWords carried={carried} topic={node.name} />
        </p>
      )}
      {notes.length > 0 && (
        <>
          <p className="hub-label">{t('hub.before')}</p>
          <ul className="hub-topic__objectives">
            {notes.map((entry, i) => (
              <li key={i}>
                <Markdown inline content={readableNote(entry.details)} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
