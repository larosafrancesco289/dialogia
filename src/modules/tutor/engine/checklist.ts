// Module: tutor engine checklist
// Responsibility: each topic as a list of things to show, read from the marked answers, and the rules that pick what is asked next.

import type { LearningPlanNode, PlanMixup } from '@/lib/types';
import type { AnswerMark, LineRef, MixupRef } from '@/modules/tutor/engine/events';
import type { TutorState } from '@/modules/tutor/engine/state';

/** Right answers of their own, in separate turns, that tick a line or clear a mix-up they showed. */
export const SHOWN_MIN = 2;
/** Tries in a row on one line before it is left and other work comes first. */
export const TRIES_IN_A_ROW = 4;
/** Tries on one line before it is left for good, since its topic was last opened. */
export const TRIES_MAX = 6;
/** By this many answers the learner has tried the skill they came for. */
export const GOAL_BY = 6;
/** Misses in a row after which a worked example comes before the next question. */
export const EXAMPLE_AFTER = 2;

export type LineStatus =
  | 'unasked'
  /** The latest answer was wrong. */
  | 'not_yet'
  | 'partly'
  /** Right only after the tutor gave the move away. */
  | 'helped'
  | 'once'
  | 'shown'
  /** Closed on the learner's word. */
  | 'said';

export type Try = {
  eventId: string;
  at: number;
  /** The reply it came before, or the card: two answers in one turn count once. */
  turn: string;
  result: 'right' | 'partly' | 'wrong';
  helped: boolean;
  quote: string;
};

type LineBase = {
  key: string;
  nodeId: string;
  text: string;
  status: LineStatus;
  /** Oldest first, since the learner last said they were unsure. */
  tries: Try[];
  /** Worked on enough for now: other lines come first. */
  left: boolean;
  /** Nothing more to ask, until it slips or the topic is taken up again. */
  settled: boolean;
};

export type SkillLine = LineBase & { kind: 'skill'; ref: LineRef };
export type MixupLine = LineBase & {
  kind: 'mixup';
  ref: MixupRef;
  /** The learner has shown it. Until then it is only likely, and its words would give it away. */
  noted: boolean;
};
export type ChecklistLine = SkillLine | MixupLine;

export const skillKey = (ref: LineRef) => `skill/${ref.nodeId}/${ref.objective}`;
export const mixupKey = (ref: MixupRef) => `mixup/${ref.nodeId}/${ref.mixupId}`;

const touches = (mark: AnswerMark): string[] => [
  ...(mark.line ? [skillKey(mark.line)] : []),
  ...mark.shown.map(mixupKey),
  ...mark.tested.map(mixupKey),
];

/** The answer as it counts for one line, or undefined when it says nothing about it. */
function tryOn(mark: AnswerMark, key: string): Try | undefined {
  const { eventId, at, turn, helped, quote } = mark;
  const base = { eventId, at, turn, helped, quote };
  if (mark.line && skillKey(mark.line) === key) return { ...base, result: mark.result };
  if (mark.shown.some((ref) => mixupKey(ref) === key)) return { ...base, result: 'wrong' };
  // Only a right answer says anything about a belief that did not show.
  if (mark.result === 'right' && mark.tested.some((ref) => mixupKey(ref) === key)) {
    return { ...base, result: 'right' };
  }
  return undefined;
}

/** Turns, not answers: the questions of one quiz are one try at a line. */
const turnsOf = (tries: readonly Try[]) => new Set(tries.map((t) => t.turn)).size;

const ownTurns = (tries: readonly Try[]) =>
  turnsOf(tries.filter((t) => t.result === 'right' && !t.helped));

function read(state: TutorState, key: string, nodeId: string, need: number) {
  const said = state.lineWords[key];
  const from = said?.marks ?? 0;
  const reopened = Math.max(from, state.counts.marksAtReopen[nodeId] ?? 0);
  const at = (start: number) =>
    state.marks.slice(start).flatMap((mark) => {
      const one = tryOn(mark, key);
      return one ? [one] : [];
    });
  const tries = at(from);
  const recent = at(reopened);
  const sinceWrong = tries.slice(tries.findLastIndex((t) => t.result === 'wrong') + 1);
  const own = ownTurns(sinceWrong);
  const last = tries.at(-1);
  let status: LineStatus = 'unasked';
  if (own >= need) status = 'shown';
  // "I know this" stands until an answer says otherwise.
  else if (said?.say === 'known' && last?.result !== 'wrong') status = 'said';
  else if (last?.result === 'wrong') status = 'not_yet';
  else if (own > 0) status = 'once';
  else if (last?.result === 'partly') status = 'partly';
  else if (last) status = 'helped';

  const lastOther = state.marks.findLastIndex((mark) => !touches(mark).includes(key));
  const run = turnsOf(at(Math.max(reopened, lastOther + 1)));
  // Taken up again, a ticked line is asked once more.
  const again = reopened > from && ownTurns(recent) === 0;
  const settled = status === 'said' || (status === 'shown' && !again);
  return {
    status,
    tries,
    settled,
    left: !settled && (run >= TRIES_IN_A_ROW || turnsOf(recent) >= TRIES_MAX),
  };
}

export function skillLine(state: TutorState, ref: LineRef): SkillLine {
  const key = skillKey(ref);
  return {
    kind: 'skill',
    key,
    ref,
    nodeId: ref.nodeId,
    text: ref.objective,
    ...read(state, key, ref.nodeId, SHOWN_MIN),
  };
}

function mixupLines(state: TutorState, node: LearningPlanNode): MixupLine[] {
  const noted = state.mastery[node.id]?.misconceptions ?? [];
  const planned = (node.mixups ?? []).filter((m) => !noted.some((one) => one.id === m.id));
  const line = (id: string, text: string, isNoted: boolean): MixupLine => {
    const ref = { nodeId: node.id, mixupId: id };
    const key = mixupKey(ref);
    return {
      kind: 'mixup',
      key,
      ref,
      nodeId: node.id,
      text,
      noted: isNoted,
      // One they never had needs only one question that would have caught it.
      ...read(state, key, node.id, isNoted ? SHOWN_MIN : 1),
    };
  };
  return [
    ...noted.map((m): MixupLine => {
      const read = line(m.id, m.description, true);
      if (!m.resolved) {
        // Noted from the first check: shown, though no marked answer says so.
        return read.status === 'unasked' ? { ...read, status: 'not_yet' } : read;
      }
      return {
        ...read,
        status: m.resolvedBy === 'learner' ? 'said' : 'shown',
        settled: true,
        left: false,
      };
    }),
    ...planned.map((m: PlanMixup) => line(m.id, m.text, false)),
  ];
}

export type TopicChecklist = { nodeId: string; skills: SkillLine[]; mixups: MixupLine[] };

export function topicChecklist(state: TutorState, node: LearningPlanNode): TopicChecklist {
  return {
    nodeId: node.id,
    skills: node.objectives.map((objective) => skillLine(state, { nodeId: node.id, objective })),
    mixups: mixupLines(state, node),
  };
}

export type ShownCount = { shown: number; total: number };

/** "2 of 3 shown": the skills only, so that a mix-up nobody asked about gives nothing away. */
export function shownCount(state: TutorState, node: LearningPlanNode): ShownCount {
  const { skills } = topicChecklist(state, node);
  return {
    shown: skills.filter((line) => line.status === 'shown').length,
    total: skills.length,
  };
}

/** The same over the whole plan. */
export function planShownCount(state: TutorState): ShownCount {
  return (state.plan?.nodes ?? []).reduce(
    (sum, node) => {
      const one = shownCount(state, node);
      return { shown: sum.shown + one.shown, total: sum.total + one.total };
    },
    { shown: 0, total: 0 },
  );
}

/** The skill the learner came for: the one the plan names, or else its last. */
export function goalLine(state: TutorState): SkillLine | undefined {
  const plan = state.plan;
  if (!plan) return undefined;
  const named = plan.goalSkill;
  const holds = plan.nodes.some(
    (node) => node.id === named?.nodeId && node.objectives.includes(named.objective),
  );
  if (named && holds) return skillLine(state, named);
  const last = plan.nodes.at(-1);
  const objective = last?.objectives.at(-1);
  return last && objective ? skillLine(state, { nodeId: last.id, objective }) : undefined;
}

/** Turns with a marked answer since the plan was first approved. */
export const answeredTurns = (state: TutorState) => new Set(state.marks.map((m) => m.turn)).size;

/** Answers left before the skill they came for is asked, or undefined once it has been tried. */
export function goalIn(state: TutorState): number | undefined {
  const goal = goalLine(state);
  if (!goal || goal.tries.length || goal.settled) return undefined;
  return Math.max(0, GOAL_BY - answeredTurns(state));
}

export type NextMove =
  | {
      kind: 'ask';
      line: ChecklistLine;
      /** Asked ahead of its topic, because it is what they came for. */
      goal: boolean;
      /** Two misses in a row: work an example first. */
      example: boolean;
    }
  /** Every line of the topic in progress is ticked or left. */
  | { kind: 'close'; nodeId: string; left: ChecklistLine[] };

const missesInARow = (line: ChecklistLine) =>
  line.tries.length - 1 - line.tries.findLastIndex((t) => t.result !== 'wrong');

const ask = (line: ChecklistLine, goal = false): NextMove => ({
  kind: 'ask',
  line,
  goal,
  example: missesInARow(line) >= EXAMPLE_AFTER,
});

/** What comes next in the topic in progress, by the rules; undefined when none is. */
export function nextMove(state: TutorState): NextMove | undefined {
  const node = state.plan?.nodes.find((n) => n.id === state.currentNodeId);
  if (!node) return undefined;
  const goal = goalLine(state);
  if (goal && goalIn(state) === 0) return ask(goal, goal.nodeId !== node.id);

  const { skills, mixups } = topicChecklist(state, node);
  const open = (line: ChecklistLine) => !line.settled && !line.left;
  const theirs = mixups.find((line) => line.noted && open(line));
  if (theirs) return ask(theirs);

  const openSkills = skills.filter(open);
  const latest = state.marks.findLast((mark) => mark.line?.nodeId === node.id)?.line;
  const same = latest && openSkills.find((line) => line.key === skillKey(latest));
  const line =
    same ??
    openSkills.find((one) => one.status === 'unasked') ??
    openSkills[0] ??
    mixups.find(open);
  if (line) return ask(line);
  return {
    kind: 'close',
    nodeId: node.id,
    left: [...skills, ...mixups.filter((m) => m.noted)].filter((one) => !one.settled),
  };
}

/** What comes next if the question now waiting is answered this way: said to the tutor ahead of time. */
export function moveAfter(state: TutorState, result: 'right' | 'wrong'): NextMove | undefined {
  const waiting = nextMove(state);
  if (waiting?.kind !== 'ask') return waiting;
  const { line } = waiting;
  const mixup = line.kind === 'mixup' ? [line.ref] : [];
  const mark: AnswerMark = {
    eventId: 'ahead',
    at: 0,
    turn: 'ahead',
    ...(line.kind === 'skill' ? { line: line.ref } : {}),
    result,
    helped: false,
    quote: '',
    tested: mixup,
    shown: result === 'wrong' ? mixup : [],
  };
  return nextMove({ ...state, marks: [...state.marks, mark] });
}

/** Whether every line of a topic is ticked or left, so it can close as done. */
export function topicWorked(state: TutorState, nodeId: string): boolean {
  const node = state.plan?.nodes.find((n) => n.id === nodeId);
  if (!node) return false;
  const { skills, mixups } = topicChecklist(state, node);
  return [...skills, ...mixups.filter((m) => m.noted)].every((line) => line.settled || line.left);
}
