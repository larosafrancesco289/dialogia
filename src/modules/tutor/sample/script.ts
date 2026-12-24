// Module: tutor sample script
// Responsibility: the sample lesson as data. Each beat is what the tutor says, what it
// records, and where the visitor's answer leads. Pure: `player.ts` puts a beat into a chat.

import {
  topicChecklist,
  type AppCommand,
  type ChecklistLine,
  type LineWord,
  type TopicChecklist,
  type TutorState,
  type TutorToolCommand,
} from '@/modules/tutor/engine';
import { t as tutorWord } from '@/modules/tutor/i18n';
import { sampleMessages, type SampleWord } from '@/modules/tutor/sample/words';

const { t } = sampleMessages;

export type SampleReply = {
  words: SampleWord;
  to: BeatId;
  /** The reply corrects the list, as the buttons on its lines do. */
  corrects?: LineWord;
};

type Beat = {
  /** The reply's paragraphs, in the language shown, read against the lesson so far. */
  says: (state: TutorState) => string[];
  /**
   * What follows once the tutor has spoken, through the engine as in any lesson: the app's mark
   * on what the visitor `said`, and the tutor's own tool calls.
   */
  does?: (state: TutorState, said: string) => (TutorToolCommand | AppCommand)[];
  /** The answers offered in the composer's place. */
  replies?: SampleReply[];
  /** Or the card the lesson waits on, and the beat after it is answered. */
  waits?: { for: 'plan' | 'quiz'; to: BeatId };
  /** Where a correction of the list leads, at the beat that asks for one. */
  corrected?: BeatId;
};

/** The list of the topic in progress. */
function listOf(state: TutorState): Pick<TopicChecklist, 'skills' | 'mixups'> {
  const node = state.plan?.nodes.find(({ id }) => id === state.currentNodeId);
  return node ? topicChecklist(state, node) : { skills: [], mixups: [] };
}

/** How much of it is shown, as the sample's words take it. */
const count = (state: TutorState) => {
  const { skills } = listOf(state);
  return { shown: skills.filter((line) => line.status === 'shown').length, total: skills.length };
};

/** The line a reply that corrects the list is about, if there is one it could be about. */
export function lineToCorrect(state: TutorState, say: LineWord): ChecklistLine | undefined {
  const { skills } = listOf(state);
  return say === 'unsure'
    ? skills.findLast((line) => line.status === 'shown')
    : skills.find((line) => !line.settled);
}

/** The replies on offer now: one that corrects the list needs a line to correct. */
export const repliesAt = (beat: Beat, state: TutorState): SampleReply[] | undefined =>
  beat.replies?.filter(({ corrects }) => !corrects || lineToCorrect(state, corrects));

const plan = (closerInSummer: 'said' | 'unsaid'): NonNullable<Beat['does']> => {
  return () => [
    {
      by: 'tutor',
      type: 'propose_plan',
      goal: t('plan.goal'),
      goalSkill: t('plan.warm.height'),
      nodes: [
        {
          name: t('plan.warm'),
          objectives: [t('plan.warm.distance'), t('plan.warm.height')],
          mixups: [{ belief: t('plan.warm.mixup'), shown: closerInSummer === 'said' }],
        },
        { name: t('plan.days'), objectives: [t('plan.days.why')] },
        { name: t('plan.world'), objectives: [t('plan.world.equator')] },
      ],
    },
  ];
};

type Skill = 'distance' | 'height';

/** The app's mark on the reply just given, as the marker would make it. */
const mark = (
  skill: Skill,
  result: AppCommand['result'],
  more: { newMixup?: SampleWord } = {},
): NonNullable<Beat['does']> => {
  return (state, said) => {
    const node = state.plan?.nodes.find(({ id }) => id === state.currentNodeId);
    if (!node) return [];
    const nodeId = node.id;
    const objective = node.objectives[skill === 'distance' ? 0 : 1];
    return [
      {
        by: 'app',
        type: 'mark_answer',
        nodeId,
        line: { nodeId, objective },
        result,
        helped: false,
        quote: said,
        // Summer in Italy and winter in Australia: a right answer there rules the idea out.
        tested:
          skill === 'distance'
            ? (node.mixups ?? []).map(({ id }) => ({ nodeId, mixupId: id }))
            : [],
        shown: [],
        ...(more.newMixup ? { newMixup: t(more.newMixup) } : {}),
      },
    ];
  };
};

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
      objective: t('plan.warm.height'),
    },
    {
      question: t('quiz.january'),
      choices: [t('quiz.january.low'), t('quiz.january.late'), t('quiz.january.away')],
      correct: 0,
      explanation: t('quiz.january.why'),
      objective: t('plan.warm.distance'),
    },
  ],
});

export function quizResult(state: TutorState): { right: number; total: number } {
  const answers = Object.values(state.quizzes).flatMap((given) => Object.values(given.answers));
  return { right: answers.filter((answer) => answer.correct).length, total: answers.length };
}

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

const ON_THE_LIST: SampleReply[] = [
  { words: 'reply.agree', to: 'agree' },
  { words: 'reply.notSure', to: 'corrected', corrects: 'unsure' },
  { words: 'reply.knowMore', to: 'corrected', corrects: 'known' },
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
    does: plan('said'),
    waits: { for: 'plan', to: 'testDistance' },
  },
  planTilt: {
    says: () => [t('plan.tilt'), t('plan.change')],
    does: plan('unsaid'),
    waits: { for: 'plan', to: 'testTilt' },
  },
  planUnsure: {
    says: () => [t('plan.unsure'), t('plan.change')],
    does: plan('unsaid'),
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
    does: mark('distance', 'right'),
    replies: LAMP,
  },
  closer: {
    says: () => [t('closer.says'), t('lamp.question')],
    does: mark('distance', 'wrong', { newMixup: 'closer.idea' }),
    replies: LAMP,
  },
  lost: {
    says: () => [t('lost.says'), t('lamp.question')],
    does: mark('distance', 'wrong'),
    replies: LAMP,
  },
  higher: {
    says: () => [t('higher.says'), t('lamp.question')],
    does: mark('height', 'right'),
    replies: LAMP,
  },
  only: {
    says: () => [t('only.says'), t('lamp.question')],
    does: mark('height', 'partly'),
    replies: LAMP,
  },

  spreads: {
    says: () => [t('spreads.says'), t('quiz.intro')],
    does: (state, said) => [...mark('height', 'right')(state, said), quiz()],
    waits: { for: 'quiz', to: 'estimate' },
  },
  same: {
    says: () => [t('same.says'), t('quiz.intro')],
    does: (state, said) => [...mark('height', 'wrong')(state, said), quiz()],
    waits: { for: 'quiz', to: 'estimate' },
  },

  estimate: {
    says: (state) => [
      t(quizScore(state)),
      t('estimate.now', { ...count(state), hub: tutorWord('hub.title') }),
      t('estimate.ask'),
    ],
    replies: [...ON_THE_LIST, { words: 'reply.how', to: 'how' }],
    corrected: 'corrected',
  },
  how: {
    says: () => [t('how.says', { hub: tutorWord('hub.title') }), t('how.ask')],
    replies: ON_THE_LIST,
    corrected: 'corrected',
  },

  agree: {
    says: (state) => [
      t(lineToCorrect(state, 'known') ? 'agree.practice' : 'agree.on'),
      t('end.says'),
    ],
  },
  corrected: {
    says: (state) => [
      t(correction(state) === 'known' ? 'raised.says' : 'lowered.says', count(state)),
      t('end.says'),
    ],
  },
};

/** The learner's own correction of the list, while no answer has been marked since. */
function correction(state: TutorState): LineWord | undefined {
  const { skills, mixups } = listOf(state);
  return [...skills, ...mixups]
    .map((line) => state.lineWords[line.key])
    .findLast((word) => word?.marks === state.marks.length)?.say;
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
  // "I know this" changes no count: it says what they know, not what they showed.
  const noted =
    correction(state) === 'unsure' ? t('aside.estimate', count(state)) : t('aside.other');
  return [isOver(beat) ? noted : `${noted} ${t('aside.carryOn')}`];
}
