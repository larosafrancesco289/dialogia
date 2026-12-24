// Module: tutor engine tutor commands
// Responsibility: `decide` for the tutor's tool calls: the gate first, then each tool's own rules.

import type {
  CarrySource,
  DiagnosticItem,
  IntakeOption,
  IntakeQuestion,
} from '@/modules/tutor/engine/events';
import { buildPlan, findPlanNode, type PlanNodeInput } from '@/modules/tutor/engine/plan';
import { LIMITS } from '@/modules/tutor/engine/rules';
import { moveAfter, topicChecklist, topicWorked } from '@/modules/tutor/engine/checklist';
import { isMeasured, remainingBudgets, type TutorState } from '@/modules/tutor/engine/state';
import { SITTING_GAP_MS, canReview, reviewSchedule } from '@/modules/tutor/engine/review';
import { gateTutorTool } from '@/modules/tutor/engine/commands/gate';
import {
  err,
  invalid,
  resolveNode,
  startTopic,
  text,
  type Emitter,
} from '@/modules/tutor/engine/commands/shared';
import type {
  CommandContext,
  TutorError,
  TutorToolCommand,
} from '@/modules/tutor/engine/commands/types';

function checkCount(label: string, count: number, limits: { min: number; max: number }) {
  if (count < limits.min || count > limits.max) {
    return invalid(`${label}: ${limits.min} to ${limits.max} expected, got ${count}.`);
  }
  return null;
}

function checkChoiceItems(
  items: Array<{ question: string; choices: string[]; correct: number }>,
): TutorError | null {
  for (const [i, item] of items.entries()) {
    const n = i + 1;
    if (!text(item.question)) return invalid(`Item ${n} has no question.`);
    const choices = item.choices.map((c) => text(c));
    const count = checkCount(`Item ${n} choices`, choices.length, LIMITS.choices);
    if (count) return count;
    if (choices.some((c) => !c)) return invalid(`Item ${n} has an empty choice.`);
    if (new Set(choices).size < choices.length) {
      return invalid(`Item ${n} has the same choice twice.`);
    }
    if (!Number.isInteger(item.correct) || item.correct < 0 || item.correct >= choices.length) {
      return invalid(
        `Item ${n}: correct must be the 0-based index of a choice (0 to ${choices.length - 1}).`,
      );
    }
  }
  return null;
}

export function decideTutor(
  state: TutorState,
  cmd: TutorToolCommand,
  ctx: CommandContext,
  out: Emitter,
): TutorError | null {
  const gate = gateTutorTool(state, ctx.flags, cmd.type);
  if (gate) return gate;

  switch (cmd.type) {
    case 'ask_intake': {
      const count = checkCount('Questions', cmd.questions.length, LIMITS.intakeQuestions);
      if (count) return count;
      const questions: IntakeQuestion[] = [];
      for (const [i, q] of cmd.questions.entries()) {
        if (!text(q.question)) return invalid(`Question ${i + 1} has no text.`);
        const options: IntakeOption[] = q.options
          .map((o) => ({ label: text(o.label), description: text(o.description) || undefined }))
          .filter((o) => o.label);
        const optionCount = checkCount(
          `Question ${i + 1} options`,
          options.length,
          LIMITS.intakeOptions,
        );
        if (optionCount) return optionCount;
        questions.push({
          id: `q${i + 1}`,
          question: text(q.question),
          ...(text(q.category) ? { category: text(q.category) } : {}),
          ...(q.allowMultiple ? { allowMultiple: true } : {}),
          options,
        });
      }
      out.push({
        type: 'intake_asked',
        intakeId: ctx.idFactory(),
        ...(text(cmd.title) ? { title: text(cmd.title) } : {}),
        questions,
      });
      return null;
    }

    case 'give_diagnostic': {
      if (!text(cmd.topic)) return invalid('The diagnostic needs a topic.');
      const count = checkCount('Items', cmd.items.length, LIMITS.diagnosticItems);
      if (count) return count;
      const bad = checkChoiceItems(cmd.items);
      if (bad) return bad;
      const items: DiagnosticItem[] = [];
      for (const [i, item] of cmd.items.entries()) {
        let nodeId: string | undefined;
        if (state.plan && text(item.nodeId)) {
          const found = resolveNode(state, item.nodeId, false);
          if (found.error) return found.error;
          nodeId = found.node.id;
        }
        items.push({
          id: `q${i + 1}`,
          question: text(item.question),
          choices: item.choices.map((c) => text(c)),
          correct: item.correct,
          ...(text(item.explanation) ? { explanation: text(item.explanation) } : {}),
          ...(nodeId ? { nodeId } : {}),
        });
      }
      out.push({
        type: 'diagnostic_given',
        diagnosticId: ctx.idFactory(),
        topic: text(cmd.topic),
        items,
      });
      return null;
    }

    case 'propose_plan': {
      const built = buildPlan(
        {
          goal: cmd.goal,
          subject: cmd.subject,
          nodes: cmd.nodes,
          goalSkill: cmd.goalSkill,
          metadata: cmd.metadata,
        },
        state.plan,
        ctx.at,
      );
      if (!built.ok) {
        const keep = state.plan
          ? ` Reuse existing topic ids to keep their progress: ${state.plan.nodes.map((n) => n.id).join(', ')}.`
          : '';
        return err(
          'invalid_plan',
          built.problems.join(' '),
          `Fix these and call propose_plan again.${keep}`,
        );
      }
      const carriedOver: Record<string, CarrySource> = {};
      // An earlier topic carries to one topic here: what was shown on it says
      // nothing yet about the topics built on it.
      const carried = new Set<string>();
      cmd.nodes.forEach((node, i) => {
        const id = built.plan.nodes[i]?.id;
        const found = carrySource(node.carriedFrom, ctx.otherChats);
        const source = found && !carried.has(`${found.chatId}/${found.nodeId}`) ? found : undefined;
        if (source) carried.add(`${source.chatId}/${source.nodeId}`);
        if (id && source) carriedOver[id] = source;
      });
      const open = state.awaiting;
      if (open?.kind === 'intake' || open?.kind === 'diagnostic') {
        out.push({ type: 'card_dismissed', card: open.kind, cardId: open.id });
      }
      out.push({
        type: 'plan_proposed',
        proposalId: ctx.idFactory(),
        plan: built.plan,
        ...(text(cmd.rationale) ? { rationale: text(cmd.rationale) } : {}),
        revision: !!state.plan,
        ...(Object.keys(carriedOver).length ? { carriedOver } : {}),
      });
      return null;
    }

    case 'give_quiz': {
      const target = quizTarget(state, cmd.nodeId, ctx.at);
      if (target.error) return target.error;
      const { nodeId, review } = target;
      const count = checkCount('Items', cmd.items.length, LIMITS.quizItems);
      if (count) return count;
      const bad = checkChoiceItems(cmd.items);
      if (bad) return bad;
      out.push({
        type: 'quiz_given',
        quizId: ctx.idFactory(),
        nodeId,
        ...(review ? { review: true as const } : {}),
        ...(text(cmd.title) ? { title: text(cmd.title) } : {}),
        items: cmd.items.map((item, i) => ({
          id: `q${i + 1}`,
          question: text(item.question),
          choices: item.choices.map((c) => text(c)),
          correct: item.correct,
          ...(text(item.explanation) ? { explanation: text(item.explanation) } : {}),
          ...objectiveOf(state, nodeId, item.objective),
        })),
      });
      return null;
    }

    case 'complete_topic': {
      const found = resolveNode(state, cmd.nodeId, true);
      if (found.error) return found.error;
      const node = found.node;
      if (node.id !== state.currentNodeId) {
        return err(
          'topic_not_current',
          `"${node.id}" is not the topic in progress.`,
          `The topic in progress is "${state.currentNodeId}". Only it can be completed.`,
        );
      }
      if (cmd.how === 'skipped') {
        if (!ctx.flags.planEditable) {
          return err(
            'not_editable',
            'Topics cannot be skipped in this session.',
            'Keep teaching until the topic is mastered.',
          );
        }
      } else if (!closable(state, node.id, ctx.answering)) {
        const { skills } = topicChecklist(state, node);
        const open = skills.filter((line) => !line.settled && !line.left).map((line) => line.text);
        return err(
          'not_ready',
          open.length
            ? `Still to show on ${node.name}: ${open.join('; ')}.`
            : `${node.name} still has a mix-up the learner showed and has not got past.`,
          ctx.flags.planEditable
            ? 'Ask what the state says comes next. If the learner asked to move on, use how "skipped".'
            : 'Ask what the state says comes next.',
        );
      }
      out.push({
        type: 'topic_completed',
        nodeId: node.id,
        how: cmd.how,
        ...(text(cmd.note) ? { note: text(cmd.note) } : {}),
      });
      return null;
    }

    case 'start_topic':
      // The chapter break is the learner's choice: the reply that closed a
      // topic cannot also open the next one.
      if (ctx.messageId && state.lastCompletedBy === ctx.messageId && state.phase === 'interlude') {
        return err(
          'learner_chooses',
          'You completed a topic in this reply; the next one cannot start in the same reply.',
          'The learner chooses what comes next at the chapter break. End this turn with a short closing line for the topic, and call start_topic only in a later turn if they ask to go on.',
        );
      }
      return startTopic(state, cmd.nodeId, 'tutor', out);
  }
}

/** Whether a topic can close as done, taking the answer the tutor is replying to as right: its mark comes after. */
const closable = (state: TutorState, nodeId: string, answering = false) =>
  topicWorked(state, nodeId) || (answering && moveAfter(state, 'right')?.kind === 'close');

/** The objective a quiz item tests: the one named, or the topic's only one. */
function objectiveOf(state: TutorState, nodeId: string, named: string | undefined) {
  const objectives = state.plan?.nodes.find((n) => n.id === nodeId)?.objectives ?? [];
  const wanted = text(named).toLowerCase();
  const objective =
    objectives.find((one) => one.toLowerCase() === wanted) ??
    objectives[Number(wanted) - 1] ??
    (objectives.length === 1 ? objectives[0] : undefined);
  return objective ? { objective } : {};
}

/**
 * Which topic a quiz is on: the one in progress by default, or one already
 * studied as a refresher, at most once a sitting. Refreshers do not spend the
 * topic's quiz budget; quizzes on the topic in progress do.
 */
function quizTarget(
  state: TutorState,
  ref: string | undefined,
  at: number,
): { nodeId: string; review: boolean; error?: undefined } | { error: TutorError } {
  const reviewable = reviewSchedule(state).map((s) => s.nodeId);
  const studied = reviewable.length
    ? `Topics already studied, which can take a refresher: ${reviewable.join(', ')}.`
    : 'No topic has been studied yet to review.';
  const current = state.currentNodeId;
  let nodeId = current;
  if (text(ref)) {
    const found = resolveNode(state, ref, false);
    if (found.error) return { error: found.error };
    nodeId = found.node.id;
  }
  if (!nodeId) {
    return {
      error: err(
        'no_current_topic',
        'No topic is in progress, so the quiz needs a topicId.',
        `Give the topicId of a topic to refresh. ${studied}`,
      ),
    };
  }
  if (nodeId === current) {
    if (remainingBudgets(state).quizzesLeft === 0) {
      return {
        error: err(
          'budget_exhausted',
          'No quizzes left for the topic in progress.',
          'Check understanding in conversation instead.',
        ),
      };
    }
    return { nodeId, review: false };
  }
  if (!canReview(state, nodeId)) {
    return {
      error: err(
        'not_studied',
        `"${nodeId}" has not been studied yet, so there is nothing to refresh.`,
        `Quiz the topic in progress (leave topicId out), or a topic already studied. ${studied}`,
      ),
    };
  }
  const recent = Object.values(state.quizzes).some(
    (quiz) => quiz.review && quiz.nodeId === nodeId && at - quiz.at < SITTING_GAP_MS,
  );
  if (recent) {
    return {
      error: err(
        'budget_exhausted',
        `${nodeId} already had a refresher in this sitting.`,
        'Talk it through in conversation instead. If the learner wants more practice on it, they can take the topic up again.',
      ),
    };
  }
  return { nodeId, review: true };
}

/**
 * The topic of another tutor chat a proposed topic continues, or undefined
 * when that chat or topic is unknown, or the topic has no estimate to carry.
 */
function carrySource(
  ref: PlanNodeInput['carriedFrom'],
  otherChats: CommandContext['otherChats'],
): CarrySource | undefined {
  const chat = ref ? otherChats?.[ref.chatId] : undefined;
  if (!ref || !chat?.plan) return undefined;
  const wanted = text(ref.topic).toLowerCase();
  const node =
    findPlanNode(chat.plan, ref.topic) ??
    chat.plan.nodes.find((n) => n.name.trim().toLowerCase() === wanted);
  if (!node || !isMeasured(chat.mastery[node.id])) return undefined;
  return { chatId: ref.chatId, nodeId: node.id, topic: node.name };
}
