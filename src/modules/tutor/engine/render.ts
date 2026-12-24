// Module: tutor engine render
// Responsibility: the compact plain-text state block the tutor reads every turn, and the learner's changes since a point in the log.

import type { LearningPlanNode, LearningRecord, LearningTopic } from '@/lib/types';
import type { TutorEvent } from '@/modules/tutor/engine/events';
import type { TutorFlags } from '@/modules/tutor/engine/flags';
import { apply, fold } from '@/modules/tutor/engine/fold';
import { effectiveEvents } from '@/modules/tutor/engine/log';
import { nextReadyNode, unmetPrerequisites } from '@/modules/tutor/engine/plan';
import {
  goalIn,
  goalLine,
  moveAfter,
  nextMove,
  shownCount,
  topicChecklist,
  type ChecklistLine,
  type LineStatus,
  type NextMove,
} from '@/modules/tutor/engine/checklist';
import {
  DAY_MS,
  HOUR_MS,
  SITTING_GAP_MS,
  dueTopics,
  lastStudiedAt,
} from '@/modules/tutor/engine/review';
import {
  currentNode,
  diagnosed,
  remainingBudgets,
  type DiagnosticRecord,
  type TutorPhase,
  type TutorState,
} from '@/modules/tutor/engine/state';

const PHASE_LINE: Record<TutorPhase, string> = {
  intake: 'intake (no plan yet: learn the goal and prior knowledge, then propose a plan)',
  proposal: "proposal (a plan proposal is waiting for the learner's approval)",
  teaching: 'teaching',
  interlude:
    'interlude (a topic just finished; the learner sees a chapter break and chooses what comes next)',
  complete: 'complete (every topic is done; offer review or propose a new plan)',
};

const HOW_LABEL = { mastered: 'shown', known: 'known already', skipped: 'skipped' } as const;

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function quote(value: string, max = 80): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return `"${clean.length > max ? `${clean.slice(0, max - 3)}...` : clean}"`;
}

/** How long ago, in the units a person would use. */
function ago(ms: number): string {
  if (ms < HOUR_MS) return 'just now';
  if (ms < DAY_MS) return `${count(Math.floor(ms / HOUR_MS), 'hour', 'hours')} ago`;
  return `${count(Math.floor(ms / DAY_MS), 'day', 'days')} ago`;
}

function topicLine(
  state: TutorState,
  node: LearningPlanNode,
  now: number | undefined,
  due: ReadonlySet<string>,
): string {
  const { shown, total } = shownCount(state, node);
  const parts: string[] = [];
  if (node.status === 'completed') {
    parts.push(node.completedHow ? `done (${HOW_LABEL[node.completedHow]})` : 'done');
  } else if (node.status === 'in_progress') {
    parts.push('in progress');
  } else {
    parts.push('not started');
  }
  parts.push(`${shown} of ${total} shown`);
  if (state.mastery[node.id]?.evidence.some((entry) => entry.carriedOver)) {
    parts.push('carried over from another chat');
  }
  if (state.mastery[node.id]?.needsReview) parts.push('flagged for review');
  const studied = now != null ? lastStudiedAt(state, node.id) : undefined;
  if (now != null && studied != null) parts.push(`last studied ${ago(now - studied)}`);
  if (due.has(node.id)) parts.push('due for a refresher');
  if (node.status === 'not_started' && state.plan) {
    const unmet = unmetPrerequisites(state.plan, node);
    if (unmet.length) parts.push(`needs ${unmet.map((n) => n.id).join(', ')}`);
  }
  return `- ${node.name} [${node.id}]: ${parts.join('; ')}`;
}

function diagnosticSummary(diagnostic: DiagnosticRecord): string | undefined {
  const answers = diagnostic.answers;
  if (!answers) return undefined;
  const scored = diagnostic.items.filter((i) => typeof i.correct === 'number');
  const right = scored.filter((i) => answers[i.id] === i.correct).length;
  // Which wrong choice they picked, not only that they missed: the picks are
  // where a shared wrong belief shows.
  const missed = scored
    .filter((i) => answers[i.id] !== i.correct)
    .map((i) => {
      const picked = i.choices[answers[i.id]];
      return `${quote(i.question, 60)} (chose ${picked == null ? 'nothing' : quote(picked, 40)}; right answer ${quote(i.choices[i.correct!], 40)})`;
    });
  return `Diagnostic on ${quote(diagnostic.topic, 60)}: ${right} of ${scored.length} right${
    missed.length ? `. Missed: ${missed.join('; ')}` : ''
  }.`;
}

/**
 * The questions of a diagnostic the learner skipped. The tutor wrote them to
 * find out what the learner believes and still doesn't know, so they are kept
 * for the topics they belong to instead of going with the card.
 */
function skippedQuestions(state: TutorState): string[] {
  return Object.values(state.diagnostics)
    .filter((diagnostic) => diagnostic.dismissed && !diagnostic.answers)
    .flatMap((diagnostic) => diagnostic.items.map((item) => `- ${quote(item.question, 160)}`));
}

/** How many questions the tutor is reminded of per topic: the most recent. */
const ASKED_SHOWN = 6;

/**
 * The questions already put to the learner on a topic, in quizzes and
 * diagnostics, most recent last, with how each went: the tutor's memory of
 * practice, so it builds on them instead of asking them again.
 */
function askedOnTopic(state: TutorState, nodeId: string, before: number): string[] {
  const asked: Array<{ seq: number; order: number; line: string }> = [];
  for (const quiz of Object.values(state.quizzes)) {
    if (quiz.nodeId !== nodeId || quiz.seq > before) continue;
    quiz.items.forEach((item, order) => {
      const answer = quiz.answers[item.id];
      const how = answer ? (answer.correct ? 'right' : 'wrong') : 'not answered';
      asked.push({ seq: quiz.seq, order, line: `- ${quote(item.question, 70)} (quiz, ${how})` });
    });
  }
  for (const diagnostic of Object.values(state.diagnostics)) {
    if (diagnostic.seq > before) continue;
    diagnostic.items.forEach((item, order) => {
      if (item.nodeId !== nodeId) return;
      const choice = diagnostic.answers?.[item.id];
      const how =
        choice == null || typeof item.correct !== 'number'
          ? 'not scored'
          : choice === item.correct
            ? 'right'
            : 'wrong';
      asked.push({
        seq: diagnostic.seq,
        order,
        line: `- ${quote(item.question, 70)} (diagnostic, ${how})`,
      });
    });
  }
  return asked
    .sort((a, b) => a.seq - b.seq || a.order - b.order)
    .slice(-ASKED_SHOWN)
    .map((entry) => entry.line);
}

const LINE_STATUS: Record<LineStatus, string> = {
  unasked: 'not asked yet',
  not_yet: 'latest answer wrong',
  partly: 'latest answer partly right',
  helped: 'right only with your help so far',
  once: 'right once on their own, once more to go',
  shown: 'shown',
  said: 'they say they know it',
};

function lineStanding(line: ChecklistLine): string {
  const last = line.tries.at(-1);
  return [
    line.status === 'not_yet' && last?.result === 'unsure'
      ? 'they did not know'
      : LINE_STATUS[line.status],
    ...(line.left ? ['tried enough for now, leave it'] : []),
    ...(last && line.status !== 'shown' ? [`latest answer: ${quote(last.quote, 100)}`] : []),
  ].join('; ');
}

/** What the tutor calls a line: its number in the topic in progress, its words when it is elsewhere. */
function lineName(state: TutorState, current: LearningPlanNode, line: ChecklistLine): string {
  if (line.kind === 'mixup') return `the mix-up ${quote(line.text, 200)}`;
  if (line.nodeId === current.id) return `line ${current.objectives.indexOf(line.text) + 1}`;
  const topic = state.plan?.nodes.find((n) => n.id === line.nodeId)?.name ?? line.nodeId;
  return `${quote(line.text, 200)}, from ${topic}`;
}

/** A move as an instruction, given the line the question now waiting is on. */
function moveWords(
  state: TutorState,
  current: LearningPlanNode,
  move: NextMove,
  from?: ChecklistLine,
): string {
  if (move.kind === 'close') {
    const left = move.left.map((line) => lineName(state, current, line));
    return `close the topic: call complete_topic, then sum up what they can now do${left.length ? ` and say plainly what is still open (${left.join('; ')})` : ''}`;
  }
  const { line } = move;
  const name = lineName(state, current, line);
  if (move.example) {
    return `work one parallel example all the way through, every step shown, then ask them a near-copy on ${name}`;
  }
  if (line.kind === 'mixup') {
    return `ask a question where this belief gives a different answer from the right idea, with no hint: ${quote(line.text, 200)}`;
  }
  if (move.goal) {
    return `have them try ${name}: it is what they came for, so they meet it now, as a first try, before its topic. Say so in a few words`;
  }
  return from?.key === line.key
    ? `ask another on ${name}, a new case of a different kind`
    : `ask about ${name}`;
}

/** The topic in progress as its checklist, and what comes next by the engine's rules. */
function checklistLines(state: TutorState, current: LearningPlanNode): string[] {
  const { skills, mixups } = topicChecklist(state, current);
  const lines = [
    'What they should be able to do here. The app marks every answer; two right on their own, in separate turns, tick a line:',
    ...skills.map((line, i) => `${i + 1}. ${line.text} [${lineStanding(line)}]`),
  ];
  if (mixups.length) {
    lines.push(
      'Mix-ups on this topic. The learner sees only the ones they have shown; never tell them another is on your list:',
      ...mixups.map(
        (line) =>
          `- ${line.text} [${line.noted ? 'they showed it' : 'likely, not seen yet'}; ${line.settled ? 'cleared' : lineStanding(line)}]`,
      ),
    );
  }
  const now = nextMove(state);
  const right = moveAfter(state, 'right');
  const wrong = moveAfter(state, 'wrong');
  // With a card open, the next step waits for their answers to it.
  if (state.awaiting || !now || !right || !wrong) return lines;
  if (now.kind === 'close') {
    lines.push(
      `Next: answer what they just wrote, then ${moveWords(state, current, now)}. If they want more practice instead, give it.`,
    );
    return lines;
  }
  const waiting = now.line;
  if (now.goal || (goalIn(state) === 0 && waiting.key === goalLine(state)?.key)) {
    // Named as due, not as asked: only the tutor knows whether its last message asked it.
    lines.push(
      `Next. What they came for is due now: ${lineName(state, current, waiting)}.`,
      `- If your last message has not asked them to try it yet: answer what they just wrote in a sentence or two, whatever it was, with no other question on it, then ${moveWords(state, current, now)}.`,
      `- If it has and they got it right: say what was right in a sentence, then ${moveWords(state, current, right, waiting)}.`,
      `- If it has and they got it wrong or did not know: help with that in the same reply, then ${moveWords(state, current, wrong, waiting)}.`,
    );
    return lines;
  }
  const staying = wrong.kind === 'ask' && wrong.line.key === waiting.key;
  lines.push(
    `Next. The question now is on ${lineName(state, current, waiting)}.`,
    `- If their message answers it right, on their own: say what was right in a sentence, then ${moveWords(state, current, right, waiting)}.`,
    `- If it answers it wrong or only partly, or they don't know: help them with that${staying ? '' : ' in this reply, without another question on it'}, then ${moveWords(state, current, wrong, waiting)}.`,
    `- If it answers nothing (a question, a request, or you have not asked yet): deal with what they wrote, then ${moveWords(state, current, now)}.`,
  );
  return lines;
}

/** The skill they came for, until they have tried it. */
function goalLines(state: TutorState): string[] {
  const goal = goalLine(state);
  const left = goalIn(state);
  if (!goal || left == null) return [];
  return [
    `What they came for: ${quote(goal.text, 200)} [${goal.nodeId}]. Not tried yet; ${left ? `the app brings it in after ${count(left, 'more answer', 'more answers')} at the latest` : 'due now'}.`,
  ];
}

/** Mix-ups they showed on other topics, waiting for the work to reach them. */
function openElsewhere(state: TutorState, current: LearningPlanNode | undefined): string[] {
  const lines = (state.plan?.nodes ?? [])
    .filter((node) => node.id !== current?.id)
    .flatMap((node) =>
      topicChecklist(state, node)
        .mixups.filter((line) => line.noted && !line.settled)
        .map((line) => `- ${line.text} [${node.id}]`),
    );
  return lines.length
    ? [
        'Mix-ups they showed on other topics. Each gets its question when the work reaches it:',
        ...lines,
      ]
    : [];
}

/** How many topics after the current one the tutor is shown the objectives of. */
const LATER_SHOWN = 2;

/**
 * The next topics in the plan with their objectives, so the tutor sees where
 * the current topic ends instead of teaching the later ones inside it.
 */
function laterTopicLines(state: TutorState): string[] {
  return (state.plan?.nodes ?? [])
    .filter((node) => node.status === 'not_started')
    .slice(0, LATER_SHOWN)
    .map((node) => `- ${node.name} [${node.id}]: ${node.objectives.join('; ')}`);
}

/** How many of the learner's other tutor chats the tutor is shown: the most recently studied. */
const OTHER_CHATS_SHOWN = 5;

const RECORD_STATE: Record<LearningTopic['state'], string> = {
  done: 'done',
  current: 'in progress',
  ready: 'not started',
  locked: 'not started',
};

/** The learner's other tutor chats, so a new plan can continue one: its subject, and topics to carry over. */
function otherChatLines(records: readonly LearningRecord[]): string[] {
  const shown = [...records].sort((a, b) => b.studiedAt - a.studiedAt).slice(0, OTHER_CHATS_SHOWN);
  if (!shown.length) return [];
  return [
    "The learner's other tutor chats, most recently studied first. If your plan continues one, give it that chat's subject word for word, and set carriedFrom on each topic they already studied there:",
    ...shown.flatMap((record) => [
      `- [${record.chatId}] ${record.subject ? `${record.subject}: ` : ''}${record.goal}${record.finished ? ' (finished)' : ''}`,
      ...record.topics.map(
        (topic) =>
          `  - ${topic.name}: ${RECORD_STATE[topic.state]}${topic.total != null ? `, ${topic.shown} of ${topic.total} shown` : ''}${topic.dueForReview ? ', due for a refresher' : ''}`,
      ),
    ]),
  ];
}

function awaitingLine(state: TutorState): string | undefined {
  const open = state.awaiting;
  if (!open) return undefined;
  switch (open.kind) {
    case 'intake':
      return "Waiting on: the learner to answer your intake questions. If they would rather skip them, or answered in chat, don't wait: propose_plan from what you know, which closes the card.";
    case 'diagnostic':
      return "Waiting on: the learner to finish your diagnostic. No other card until they do. If they would rather skip it, don't wait: ask one of its questions in chat, the one a common wrong belief is likeliest to get wrong rather than a routine calculation, then propose_plan from their answer, which closes the card.";
    case 'quiz': {
      const quiz = state.quizzes[open.id];
      const done = quiz ? Object.keys(quiz.answers).length : 0;
      const total = quiz?.items.length ?? 0;
      return `Waiting on: the learner to finish your quiz (${done} of ${total} answered). No other card until they do.`;
    }
    case 'proposal':
      return 'Waiting on: the learner to approve or decline your plan proposal.';
  }
}

function controlsLine(flags: TutorFlags): string {
  const plan = flags.planEditable ? 'may change the plan' : 'may not change the plan';
  const checklist = !flags.learnerModelVisible
    ? 'does not see the checklist (do not mention it)'
    : flags.learnerModelEditable
      ? 'sees the checklist and may correct it'
      : 'sees the checklist but may not correct it';
  return `Learner controls: ${plan}; ${checklist}.`;
}

export type RenderOptions = {
  flags: TutorFlags;
  /** The time of the request. Without it the block says nothing about time. */
  now?: number;
  /** When the conversation last moved before this message, to tell a return after a break. */
  lastExchangeAt?: number;
  /** From `learnerChangesSince`: shown last, as authoritative. */
  learnerChanges?: string[];
  /** The learner's other tutor chats, shown until this chat has a plan. */
  otherChats?: readonly LearningRecord[];
  /**
   * The log position `learnerChanges` starts from. Cards given after it came in
   * the tutor's last reply, and their answers are reported in `learnerChanges`;
   * listing them again as earlier questions reads as having asked them twice.
   */
  since?: number;
};

/** The tutor's view of the session, rendered fresh for every request. Plain text, short. */
export function renderStateBlock(state: TutorState, options: RenderOptions): string {
  const lines: string[] = ['Tutor state'];
  const plan = state.plan;
  const current = currentNode(state);
  const now = options.now;
  const due = now != null ? dueTopics(state, now) : [];
  const dueIds = new Set(due.map((schedule) => schedule.nodeId));
  if (now != null && options.lastExchangeAt != null) {
    const gap = now - options.lastExchangeAt;
    if (gap >= SITTING_GAP_MS) {
      lines.push(`Back after a break: the last exchange here was ${ago(gap)}.`);
    }
  }
  const before = options.since ?? Infinity;

  if (plan) {
    const done = plan.nodes.filter((n) => n.status === 'completed').length;
    lines.push(`Goal: ${plan.goal} (${done} of ${plan.nodes.length} topics done)`);
  }
  lines.push(`Phase: ${PHASE_LINE[state.phase]}`);

  if (current) {
    lines.push(`Current topic: ${current.name} [${current.id}]`, ...checklistLines(state, current));
    const asked = askedOnTopic(state, current.id, before);
    if (asked.length) {
      lines.push(
        'Card questions on this topic so far, each asked once, the latest last, with how it went. Your next question uses a new case and new numbers:',
        ...asked,
      );
    }
    lines.push(...goalLines(state));
    const later = laterTopicLines(state);
    if (later.length) {
      lines.push(
        'Coming up in the plan, with their own objectives. Teach these there, not inside the current topic:',
        ...later,
      );
    }
  } else if (state.phase === 'interlude') {
    const next = nextReadyNode(plan);
    if (next) lines.push(`Next in the plan: ${next.name} [${next.id}]`);
  }

  if (plan) {
    lines.push('Topics:');
    for (const node of plan.nodes) lines.push(topicLine(state, node, now, dueIds));
    if (due.length) {
      const name = (id: string) => plan.nodes.find((n) => n.id === id)?.name ?? id;
      const numbered = (id: string) =>
        (plan.nodes.find((n) => n.id === id)?.objectives ?? [])
          .map((objective, i) => `${i + 1}. ${objective}`)
          .join('; ');
      lines.push(
        'Due for a refresher, studied a while ago and not practised since:',
        ...due.map((s) => `- ${name(s.nodeId)} [${s.nodeId}]: ${numbered(s.nodeId)}`),
      );
    }
    lines.push(...openElsewhere(state, current));
  }

  if (state.proposal) {
    const kind = state.proposal.revision ? 'revision' : 'plan';
    lines.push(
      `Pending ${kind} proposal: ${state.proposal.plan.nodes.map((n) => n.id).join(', ')}.`,
    );
  } else if (state.lastDeclined) {
    const feedback = state.lastDeclined.feedback;
    lines.push(
      `The learner declined your last plan proposal${feedback ? `: ${quote(feedback, 200)}.` : '.'}`,
    );
  }

  if (!plan) {
    for (const intake of Object.values(state.intakes)) {
      const responses = intake.responses;
      if (!responses) continue;
      lines.push('Intake answers:');
      for (const question of intake.questions) {
        const answer = responses[question.id];
        if (answer?.length) lines.push(`- ${quote(question.question, 60)}: ${answer.join(', ')}`);
      }
    }
    lines.push(...otherChatLines(options.otherChats ?? []));
  }
  // Kept through teaching: the picks are what the first topics have to confront.
  const summaries = Object.values(state.diagnostics)
    .filter((diagnostic) => diagnostic.seq <= before)
    .map(diagnosticSummary)
    .filter((summary): summary is string => !!summary);
  lines.push(...summaries);
  if (plan && summaries.some((summary) => summary.includes('. Missed: '))) {
    lines.push('Those picks show what they believe: make the teaching confront it.');
  }
  const skipped = plan && state.phase !== 'complete' ? skippedQuestions(state) : [];
  if (skipped.length) {
    lines.push(
      'Questions from the diagnostic they skipped, so you still do not know what they believe here. When the work reaches the topic one belongs to, ask it in chat, once, before you explain. Start with the one a common wrong belief is likeliest to get wrong, not a routine calculation, and leave out any you have already asked:',
      ...skipped,
    );
  }
  const heardBack =
    Object.values(state.intakes).some((i) => !!i.responses) ||
    Object.values(state.diagnostics).some((d) => !!d.answers);
  if (
    !plan &&
    !state.proposal &&
    state.awaiting?.kind !== 'diagnostic' &&
    heardBack &&
    !diagnosed(state) &&
    remainingBudgets(state).diagnosticsLeft > 0
  ) {
    lines.push(
      'No diagnostic yet. Unless they are new to the subject, see them try before you plan: give_diagnostic on the weak spot they named or the skill they claim, and on the other ideas their goal needs, so the plan rests on what they do.',
    );
  }
  const waiting = awaitingLine(state);
  if (waiting) lines.push(waiting);

  const budgets = remainingBudgets(state);
  const quizzes =
    budgets.quizzesLeft != null
      ? `${count(budgets.quizzesLeft, 'quiz', 'quizzes')} left on this topic, `
      : '';
  lines.push(
    `Budget: ${quizzes}${count(budgets.diagnosticsLeft, 'diagnostic', 'diagnostics')} left.`,
  );
  lines.push(controlsLine(options.flags));

  if (options.learnerChanges?.length) {
    lines.push(
      "Since the learner's last message, the learner changed (authoritative: these are the learner's decisions; build on them, do not undo them):",
      ...options.learnerChanges.map((line) => `- ${line}`),
    );
  }
  return lines.join('\n');
}

const lineText = (state: TutorState, nodeId: string, mixupId = '') =>
  state.mastery[nodeId]?.misconceptions.find((m) => m.id === mixupId)?.description ??
  state.plan?.nodes.find((n) => n.id === nodeId)?.mixups?.find((m) => m.id === mixupId)?.text ??
  mixupId;

/**
 * Plain sentences for what the learner did after `seq`: answers, approvals,
 * and the quiet edits (mark known, flags) that never sent a message.
 * Replays the log so each change can say what it changed from.
 */
export function learnerChangesSince(
  state: TutorState,
  events: readonly TutorEvent[],
  seq: number,
): string[] {
  const sorted = effectiveEvents(events);
  let rolling = fold(sorted.filter((e) => e.seq <= seq));
  const name = (id: string) =>
    state.plan?.nodes.find((n) => n.id === id)?.name ??
    rolling.plan?.nodes.find((n) => n.id === id)?.name ??
    id;

  const lines: string[] = [];
  const quizLines = new Map<string, number>();

  for (const event of sorted) {
    if (event.seq <= seq) continue;
    rolling = apply(rolling, event);
    const begun = event.type === 'plan_approved' && event.by !== 'learner';
    if (event.by !== 'learner' && !begun) continue;

    switch (event.type) {
      case 'intake_answered': {
        const intake = rolling.intakes[event.intakeId];
        const answers = (intake?.questions ?? [])
          .filter((q) => event.responses[q.id]?.length)
          .map((q) => `${quote(q.question, 60)}: ${event.responses[q.id].join(', ')}`);
        lines.push(`Answered the intake. ${answers.join('; ')}`);
        break;
      }
      case 'diagnostic_answered': {
        const diagnostic = rolling.diagnostics[event.diagnosticId];
        const summary = diagnostic && diagnosticSummary(diagnostic);
        if (summary) lines.push(`Finished the diagnostic. ${summary}`);
        break;
      }
      case 'quiz_answered':
        if (!quizLines.has(event.quizId)) {
          quizLines.set(event.quizId, lines.length);
          lines.push('');
        }
        break;
      case 'plan_approved':
        lines.push(
          begun
            ? 'Went on with the lesson without approving or declining your plan, so the app has begun it. They can still change it. Teach; do not ask them to approve it.'
            : 'Approved your plan proposal.',
        );
        break;
      case 'plan_declined':
        lines.push(
          `Declined your plan proposal${event.feedback ? `: ${quote(event.feedback, 200)}.` : '.'}`,
        );
        break;
      case 'topic_started':
        lines.push(`Started ${name(event.nodeId)}.`);
        break;
      case 'topic_completed': {
        const topic = name(event.nodeId);
        if (event.how === 'known') {
          lines.push(`Marked ${topic} as already known.`);
        } else if (event.how === 'skipped') {
          lines.push(`Skipped ${topic}.`);
        } else {
          lines.push(`Completed ${topic}.`);
        }
        break;
      }
      case 'topic_reopened':
        lines.push(`Reopened ${name(event.nodeId)} for more practice.`);
        break;
      case 'line_said': {
        const words = event.objective ?? lineText(rolling, event.nodeId, event.mixupId);
        lines.push(
          event.say === 'known'
            ? `Said they know ${quote(words, 200)} on ${name(event.nodeId)}. Take their word for it.`
            : `Said they are not sure about ${quote(words, 200)} on ${name(event.nodeId)}. It is open again.`,
        );
        break;
      }
      case 'misconception_resolved': {
        const m = rolling.mastery[event.nodeId]?.misconceptions.find(
          (x) => x.id === event.misconceptionId,
        );
        lines.push(
          `Marked the misconception ${quote(m?.description ?? event.misconceptionId, 80)} on ${name(event.nodeId)} as resolved.`,
        );
        break;
      }
      case 'review_flagged':
        lines.push(
          event.flagged
            ? `Flagged ${name(event.nodeId)} for review.`
            : `Removed the review flag from ${name(event.nodeId)}.`,
        );
        break;
      case 'card_dismissed':
        lines.push(`Closed your ${event.card} without finishing it.`);
        break;
      default:
        break;
    }
  }

  for (const [quizId, index] of quizLines) {
    const quiz = rolling.quizzes[quizId];
    if (!quiz) continue;
    const answered = quiz.items.filter((item) => quiz.answers[item.id]);
    const right = answered.filter((item) => quiz.answers[item.id].correct).length;
    const missed = answered
      .filter((item) => !quiz.answers[item.id].correct)
      .map(
        (item) =>
          `${quote(item.question, 60)} (chose ${quote(item.choices[quiz.answers[item.id].choice], 40)}; right answer ${quote(item.choices[item.correct], 40)})`,
      );
    lines[index] =
      `Answered your quiz on ${name(quiz.nodeId)}: ${right} of ${answered.length} right` +
      (answered.length < quiz.items.length ? ` (${quiz.items.length} items)` : '') +
      (missed.length ? `. Missed: ${missed.join('; ')}.` : '.');
  }
  return lines;
}
