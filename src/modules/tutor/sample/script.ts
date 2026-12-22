// Module: tutor sample script
// Responsibility: the sample lesson as data. Each beat is what the tutor says, what it
// records, and where the visitor's answer leads. Pure: `player.ts` puts a beat into a chat.

import {
  READY,
  confidenceOf,
  explainTopic,
  openMisconceptions,
  percent,
  shownGone,
  type TutorState,
  type TutorToolCommand,
} from '@/modules/tutor/engine';
import { formatPercent } from '@/lib/i18n/format';
import { t as tutorWord } from '@/modules/tutor/i18n';
import { sampleMessages, type SampleWord } from '@/modules/tutor/sample/words';

const { t } = sampleMessages;

export type SampleReply = {
  words: SampleWord;
  to: BeatId;
  /** The reply moves the estimate, as the buttons beside it in the interface do. */
  corrects?: 'up' | 'down';
};

type Beat = {
  /** The reply's paragraphs, in the language shown, read against the lesson so far. */
  says: (state: TutorState) => string[];
  /** What the tutor does once it has spoken: through the engine, like any tutor's tool call. */
  does?: (state: TutorState) => TutorToolCommand[];
  /** The answers offered in the composer's place. */
  replies?: SampleReply[];
  /** Or the card the lesson waits on, and the beat after it is answered. */
  waits?: { for: 'plan' | 'quiz'; to: BeatId };
  /** Where a correction of the estimate leads, at the beat that asks for one. */
  corrected?: BeatId;
};

/** The estimate of the topic in progress, as the interface writes it. */
const estimate = (state: TutorState) =>
  formatPercent(percent(confidenceOf(state, state.currentNodeId ?? '')) / 100);

const plan = (start: { value: number; reason: SampleWord }): NonNullable<Beat['does']> => {
  return () => [
    {
      by: 'tutor',
      type: 'propose_plan',
      goal: t('plan.goal'),
      nodes: [
        {
          name: t('plan.warm'),
          objectives: [t('plan.warm.distance'), t('plan.warm.height')],
          startingEstimate: { value: start.value, reason: t(start.reason) },
        },
        { name: t('plan.days'), objectives: [t('plan.days.why')] },
        { name: t('plan.world'), objectives: [t('plan.world.equator')] },
      ],
    },
  ];
};

const observed = (
  kind: 'explained' | 'applied' | 'struggled',
  note: SampleWord,
): TutorToolCommand => ({
  by: 'tutor',
  type: 'record_evidence',
  source: 'observation',
  kind,
  note: t(note),
});

const quiz = (): TutorToolCommand => ({
  by: 'tutor',
  type: 'give_quiz',
  title: t('plan.warm'),
  items: [
    {
      question: t('quiz.tilt'),
      choices: [t('quiz.tilt.stronger'), t('quiz.tilt.none'), t('quiz.tilt.same')],
      correct: 1,
      explanation: t('quiz.tilt.why'),
    },
    {
      question: t('quiz.january'),
      choices: [t('quiz.january.low'), t('quiz.january.late'), t('quiz.january.away')],
      correct: 0,
      explanation: t('quiz.january.why'),
    },
  ],
});

export function quizResult(state: TutorState): { right: number; total: number } {
  const answers = Object.values(state.quizzes).flatMap((given) => Object.values(given.answers));
  return { right: answers.filter((answer) => answer.correct).length, total: answers.length };
}

/**
 * The idea about leaning closer, once it is gone: by the engine's own rule, and with no miss
 * in the quiz, whose questions that idea gets wrong.
 */
const clearedIdea = (state: TutorState) => {
  const nodeId = state.currentNodeId ?? '';
  const { right, total } = quizResult(state);
  return right < total
    ? undefined
    : openMisconceptions(state, nodeId).find((idea) => shownGone(state, nodeId, idea.id));
};

const quizScore = (state: TutorState): SampleWord => {
  const { right, total } = quizResult(state);
  return right === total ? 'estimate.both' : right ? 'estimate.one' : 'estimate.none';
};

const TESTS_DISTANCE: SampleReply[] = [
  { words: 'reply.cannot', to: 'seen' },
  { words: 'reply.leans', to: 'closer' },
  { words: 'reply.lost', to: 'lost' },
];
const LAMP: SampleReply[] = [
  { words: 'reply.spreads', to: 'spreads' },
  { words: 'reply.same', to: 'same' },
];

const ON_THE_ESTIMATE: SampleReply[] = [
  { words: 'reply.agree', to: 'agree' },
  { words: 'reply.tooHigh', to: 'corrected', corrects: 'down' },
  { words: 'reply.tooLow', to: 'corrected', corrects: 'up' },
];

export type BeatId =
  | 'open'
  | 'planDistance'
  | 'planTilt'
  | 'planUnsure'
  | 'testDistance'
  | 'testUnsure'
  | 'testTilt'
  | 'seen'
  | 'closer'
  | 'lost'
  | 'higher'
  | 'only'
  | 'spreads'
  | 'same'
  | 'estimate'
  | 'how'
  | 'agree'
  | 'corrected';

export const BEATS: Record<BeatId, Beat> = {
  open: {
    says: () => [t('open.about'), t('open.question')],
    replies: [
      { words: 'reply.distance', to: 'planDistance' },
      { words: 'reply.tilt', to: 'planTilt' },
      { words: 'reply.unsure', to: 'planUnsure' },
    ],
  },

  planDistance: {
    says: () => [t('plan.distance'), t('plan.change')],
    does: plan({ value: 0.15, reason: 'start.distance' }),
    waits: { for: 'plan', to: 'testDistance' },
  },
  planTilt: {
    says: () => [t('plan.tilt'), t('plan.change')],
    does: plan({ value: 0.45, reason: 'start.tilt' }),
    waits: { for: 'plan', to: 'testTilt' },
  },
  planUnsure: {
    says: () => [t('plan.unsure'), t('plan.change')],
    does: plan({ value: 0.2, reason: 'start.unsure' }),
    waits: { for: 'plan', to: 'testUnsure' },
  },

  testDistance: {
    says: () => [t('test.distance'), t('test.australia')],
    replies: TESTS_DISTANCE,
  },
  testUnsure: {
    says: () => [t('test.unsure'), t('test.australia')],
    replies: TESTS_DISTANCE,
  },
  testTilt: {
    says: () => [t('test.tilt')],
    replies: [
      { words: 'reply.closer', to: 'closer' },
      { words: 'reply.higher', to: 'higher' },
      { words: 'reply.only', to: 'only' },
    ],
  },

  seen: {
    says: () => [t('seen.says'), t('lamp.question')],
    does: () => [observed('explained', 'seen.note')],
    replies: LAMP,
  },
  closer: {
    says: () => [t('closer.says'), t('lamp.question')],
    does: () => [{ by: 'tutor', type: 'note_misconception', description: t('closer.idea') }],
    replies: LAMP,
  },
  lost: { says: () => [t('lost.says'), t('lamp.question')], replies: LAMP },
  higher: {
    says: () => [t('higher.says'), t('lamp.question')],
    does: () => [observed('explained', 'higher.note')],
    replies: LAMP,
  },
  only: { says: () => [t('only.says'), t('lamp.question')], replies: LAMP },

  spreads: {
    says: () => [t('spreads.says'), t('quiz.intro')],
    does: () => [observed('applied', 'spreads.note'), quiz()],
    waits: { for: 'quiz', to: 'estimate' },
  },
  same: {
    says: () => [t('same.says'), t('quiz.intro')],
    does: () => [observed('struggled', 'same.note'), quiz()],
    waits: { for: 'quiz', to: 'estimate' },
  },

  estimate: {
    says: (state) => [
      clearedIdea(state) ? `${t(quizScore(state))} ${t('estimate.cleared')}` : t(quizScore(state)),
      t('estimate.now', { percent: estimate(state) }),
      t('estimate.ask'),
    ],
    does: (state) => {
      const idea = clearedIdea(state);
      return idea ? [{ by: 'tutor', type: 'resolve_misconception', misconceptionId: idea.id }] : [];
    },
    replies: [...ON_THE_ESTIMATE, { words: 'reply.how', to: 'how' }],
    corrected: 'corrected',
  },
  how: {
    says: () => [t('how.says', { hub: tutorWord('hub.title') }), t('how.ask')],
    replies: ON_THE_ESTIMATE,
    corrected: 'corrected',
  },

  agree: {
    says: (state) => [
      t(confidenceOf(state, state.currentNodeId ?? '') >= READY ? 'agree.on' : 'agree.practice'),
      t('end.says'),
    ],
  },
  corrected: {
    says: (state) => [
      t(correction(state) === 'raised' ? 'raised.says' : 'lowered.says', {
        percent: estimate(state),
      }),
      t('end.says'),
    ],
  },
};

/** Which way the learner's own correction moved the estimate, while it is the last word on it. */
function correction(state: TutorState): 'raised' | 'lowered' | undefined {
  const last = explainTopic(state, state.currentNodeId ?? '')?.steps.at(-1);
  if (last?.kind !== 'adjusted') return undefined;
  return last.after > last.before ? 'raised' : 'lowered';
}

/** A stored position: over, or one this build does not know (a later version's), is the end. */
export const beatAt = (id: string): Beat =>
  Object.hasOwn(BEATS, id) ? BEATS[id as BeatId] : BEATS.agree;

export const isOver = (beat: Beat) => !beat.replies && !beat.waits;

/** The card the lesson was waiting on has been answered. */
export function cardAnswered(beat: Beat, state: TutorState): boolean {
  if (beat.waits?.for === 'plan') return !!state.plan;
  if (beat.waits?.for === 'quiz') return Object.keys(state.quizzes).length > 0 && !state.awaiting;
  return false;
}

/**
 * Where something the visitor did in the interface leads: on, when it is what the lesson
 * was waiting for; otherwise nowhere, and the tutor only acknowledges it (`aside`).
 */
export function beatAfterAction(beat: Beat, state: TutorState): BeatId | undefined {
  if (beat.waits && cardAnswered(beat, state)) return beat.waits.to;
  return beat.corrected && correction(state) ? beat.corrected : undefined;
}

/** The tutor's word on an action the script did not ask for. */
export function aside(beat: Beat, state: TutorState): string[] {
  const noted = correction(state)
    ? t('aside.estimate', { percent: estimate(state) })
    : t('aside.other');
  return [isOver(beat) ? noted : `${noted} ${t('aside.carryOn')}`];
}
