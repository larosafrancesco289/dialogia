// Module: tutor engine learner commands
// Responsibility: `decide` for what the learner does on a card or in the plan, and what approving a plan sets in motion.

import { topicChecklist } from '@/modules/tutor/engine/checklist';
import { apply } from '@/modules/tutor/engine/fold';
import { nextReadyNode } from '@/modules/tutor/engine/plan';
import {
  CARRIED_MAX,
  diagnosticWeight,
  markKnownTarget,
  quizWeight,
} from '@/modules/tutor/engine/rules';
import {
  confidenceOf,
  isMeasured,
  openMisconceptions,
  quizFinished,
  type TutorState,
} from '@/modules/tutor/engine/state';
import {
  err,
  invalid,
  resolveNode,
  shorten,
  startTopic,
  text,
  type Emitter,
} from '@/modules/tutor/engine/commands/shared';
import type {
  CommandContext,
  LearnerCommand,
  TutorError,
} from '@/modules/tutor/engine/commands/types';

function nodeName(state: TutorState, nodeId: string): string {
  return state.plan?.nodes.find((n) => n.id === nodeId)?.name ?? nodeId;
}

function notEditable(what: string): TutorError {
  return err(
    'not_editable',
    `${what} is not available in this session.`,
    'The study settings turn it off.',
  );
}

/** Puts a proposal in force and opens its first topic: on the learner's word, or as the app begins it. */
export function approvePlan(
  state: TutorState,
  proposalId: string,
  ctx: CommandContext,
  out: Emitter,
): TutorError | null {
  const stale = checkProposal(state, proposalId);
  if (stale) return stale;
  const approved = out.push({ type: 'plan_approved', proposalId });
  const after = apply(state, approved);
  placeCarriedOver(state, after, out, ctx.otherChats);
  noteShownMixups(after, out);
  if (!after.currentNodeId) {
    const next = nextReadyNode(after.plan);
    if (next) out.push({ type: 'topic_started', nodeId: next.id }, 'system');
  }
  return null;
}

export function decideLearner(
  state: TutorState,
  cmd: LearnerCommand,
  ctx: CommandContext,
  out: Emitter,
): TutorError | null {
  const { flags } = ctx;
  switch (cmd.type) {
    case 'answer_intake': {
      const intake = state.intakes[cmd.intakeId];
      if (!intake)
        return err(
          'unknown_card',
          `There is no intake "${cmd.intakeId}".`,
          'Answer the latest intake card.',
        );
      if (intake.responses)
        return err('already_answered', 'This intake was already answered.', 'Nothing to do.');
      if (intake.dismissed) return err('card_closed', 'This intake was closed.', 'Nothing to do.');
      const ids = intake.questions.map((q) => q.id);
      const responses: Record<string, string[]> = {};
      for (const [id, values] of Object.entries(cmd.responses)) {
        if (!ids.includes(id)) {
          return err(
            'unknown_item',
            `There is no question "${id}".`,
            `Valid question ids: ${ids.join(', ')}.`,
          );
        }
        const clean = values.map((v) => text(v)).filter(Boolean);
        if (clean.length) responses[id] = clean;
      }
      if (!Object.keys(responses).length) return invalid('Answer at least one question.');
      out.push({ type: 'intake_answered', intakeId: intake.intakeId, responses });
      return null;
    }

    case 'answer_diagnostic': {
      const diagnostic = state.diagnostics[cmd.diagnosticId];
      if (!diagnostic) {
        return err(
          'unknown_card',
          `There is no diagnostic "${cmd.diagnosticId}".`,
          'Answer the latest diagnostic card.',
        );
      }
      if (diagnostic.answers)
        return err('already_answered', 'This diagnostic was already answered.', 'Nothing to do.');
      if (diagnostic.dismissed)
        return err('card_closed', 'This diagnostic was closed.', 'Nothing to do.');
      const ids = diagnostic.items.map((i) => i.id);
      for (const id of Object.keys(cmd.answers)) {
        if (!ids.includes(id)) {
          return err(
            'unknown_item',
            `There is no item "${id}".`,
            `Valid item ids: ${ids.join(', ')}.`,
          );
        }
      }
      const missing = ids.filter((id) => typeof cmd.answers[id] !== 'number');
      if (missing.length) {
        return err(
          'incomplete_answers',
          `Unanswered: ${missing.join(', ')}.`,
          'Answer every item, then submit.',
        );
      }
      for (const item of diagnostic.items) {
        const choice = cmd.answers[item.id];
        if (!Number.isInteger(choice) || choice < 0 || choice >= item.choices.length) {
          return err(
            'invalid_choice',
            `Item ${item.id} has no choice ${choice}.`,
            `Choose 0 to ${item.choices.length - 1}.`,
          );
        }
      }
      out.push({
        type: 'diagnostic_answered',
        diagnosticId: diagnostic.diagnosticId,
        answers: cmd.answers,
      });
      for (const item of diagnostic.items) {
        if (typeof item.correct !== 'number') continue;
        const target = item.nodeId ?? state.currentNodeId;
        if (!target || !state.mastery[target]) continue;
        const correct = cmd.answers[item.id] === item.correct;
        out.push(
          {
            type: 'evidence_recorded',
            nodeId: target,
            source: 'diagnostic',
            kind: correct ? 'correct_answer' : 'incorrect_answer',
            weight: diagnosticWeight(correct),
            note: `Diagnostic, ${correct ? 'right' : 'wrong'}: "${shorten(item.question)}"`,
            ref: { diagnosticId: diagnostic.diagnosticId, itemId: item.id },
          },
          'system',
        );
      }
      return null;
    }

    case 'answer_quiz_item': {
      const quiz = state.quizzes[cmd.quizId];
      if (!quiz)
        return err(
          'unknown_card',
          `There is no quiz "${cmd.quizId}".`,
          'Answer the latest quiz card.',
        );
      if (quiz.dismissed) return err('card_closed', 'This quiz was closed.', 'Nothing to do.');
      const item = quiz.items.find((i) => i.id === cmd.itemId);
      if (!item) {
        return err(
          'unknown_item',
          `There is no item "${cmd.itemId}" in this quiz.`,
          `Valid item ids: ${quiz.items.map((i) => i.id).join(', ')}.`,
        );
      }
      if (quiz.answers[item.id])
        return err('already_answered', 'This item was already answered.', 'Nothing to do.');
      if (!Number.isInteger(cmd.choice) || cmd.choice < 0 || cmd.choice >= item.choices.length) {
        return err(
          'invalid_choice',
          `There is no choice ${cmd.choice}.`,
          `Choose 0 to ${item.choices.length - 1}.`,
        );
      }
      const correct = cmd.choice === item.correct;
      out.push({
        type: 'quiz_answered',
        quizId: quiz.quizId,
        itemId: item.id,
        choice: cmd.choice,
        correct,
      });
      if (state.mastery[quiz.nodeId]) {
        out.push(
          {
            type: 'evidence_recorded',
            nodeId: quiz.nodeId,
            source: 'quiz',
            kind: correct ? 'correct_answer' : 'incorrect_answer',
            weight: quizWeight(correct),
            note: `Quiz, ${correct ? 'right' : 'wrong'}: "${shorten(item.question)}"`,
            ref: { quizId: quiz.quizId, itemId: item.id },
          },
          'system',
        );
      }
      return null;
    }

    case 'approve_plan':
      return approvePlan(state, cmd.proposalId, ctx, out);

    case 'decline_plan': {
      const stale = checkProposal(state, cmd.proposalId);
      if (stale) return stale;
      if (!flags.planEditable) return notEditable('Declining the plan');
      out.push({
        type: 'plan_declined',
        proposalId: cmd.proposalId,
        ...(text(cmd.feedback) ? { feedback: text(cmd.feedback) } : {}),
      });
      return null;
    }

    case 'start_topic': {
      if (state.phase !== 'teaching' && state.phase !== 'interlude') {
        return err(
          'wrong_phase',
          `A topic cannot be started in the ${state.phase} phase.`,
          state.phase === 'proposal'
            ? 'Approve or decline the pending plan first.'
            : state.phase === 'complete'
              ? 'Every topic is done. Reopen one for more practice.'
              : 'There is no plan yet.',
        );
      }
      if (state.phase === 'teaching' && !flags.planEditable)
        return notEditable('Switching topics mid-topic');
      return startTopic(state, cmd.nodeId, 'learner', out);
    }

    case 'mark_known': {
      if (!flags.planEditable) return notEditable('Marking a topic as known');
      const found = resolveNode(state, cmd.nodeId, false);
      if (found.error) return found.error;
      const node = found.node;
      if (node.status === 'completed') {
        return err('topic_completed', `${node.name} is already completed.`, 'Nothing to do.');
      }
      const confidence = confidenceOf(state, node.id);
      const floor = markKnownTarget(confidence);
      if (flags.learnerModelEditable && floor !== confidence) {
        out.push({
          type: 'evidence_recorded',
          nodeId: node.id,
          source: 'learner',
          kind: 'marked_known',
          setTo: floor,
          note: 'Marked as already known.',
        });
      }
      out.push({ type: 'topic_completed', nodeId: node.id, how: 'known' });
      return null;
    }

    case 'skip_topic': {
      if (!flags.planEditable) return notEditable('Skipping a topic');
      const found = resolveNode(state, cmd.nodeId, false);
      if (found.error) return found.error;
      if (found.node.status === 'completed') {
        return err('topic_completed', `${found.node.name} is already completed.`, 'Nothing to do.');
      }
      out.push({ type: 'topic_completed', nodeId: found.node.id, how: 'skipped' });
      return null;
    }

    // "Not yet, more practice" at a chapter break and "Take it up again" in
    // Revise are one choice: the topic comes back with its estimate as it
    // stands (asking to practise is not evidence), and closing it again as done
    // needs fresh work, counted from the reopening.
    case 'reopen_topic':
    case 'more_practice': {
      if (!flags.planEditable) return notEditable('Reopening a topic');
      const found = resolveNode(state, cmd.nodeId, false);
      if (found.error) return found.error;
      if (found.node.status !== 'completed') {
        return err(
          'topic_not_completed',
          `${found.node.name} is not completed.`,
          'Only a completed topic can be reopened.',
        );
      }
      out.push({ type: 'topic_reopened', nodeId: found.node.id });
      return null;
    }

    case 'say_line': {
      if (!flags.learnerModelEditable) return notEditable('Correcting the checklist');
      const found = resolveNode(state, cmd.nodeId, false);
      if (found.error) return found.error;
      const node = found.node;
      const { skills, mixups } = topicChecklist(state, node);
      const line =
        cmd.objective != null
          ? skills.find((one) => one.ref.objective === cmd.objective)
          : mixups.find((one) => one.ref.mixupId === cmd.mixupId);
      if (!line) return err('unknown_item', 'That line is not on the list.', 'Nothing to do.');
      if (cmd.say === 'known' && line.settled) {
        return err('nothing_to_change', 'That line is already settled.', 'Nothing to do.');
      }
      out.push(
        line.kind === 'skill'
          ? { type: 'line_said', say: cmd.say, ...line.ref }
          : { type: 'line_said', say: cmd.say, ...line.ref },
      );
      return null;
    }

    case 'resolve_misconception':
      if (!flags.learnerModelEditable) return notEditable('Correcting the learner model');
      return clearMisconception(state, cmd, out);

    case 'flag_review': {
      if (!flags.learnerModelEditable) return notEditable('Flagging a topic for review');
      const found = resolveNode(state, cmd.nodeId, false);
      if (found.error) return found.error;
      if (!!state.mastery[found.node.id]?.needsReview === cmd.flagged) {
        return err(
          'nothing_to_change',
          `${nodeName(state, found.node.id)} is already ${cmd.flagged ? 'flagged' : 'not flagged'} for review.`,
          'Nothing to do.',
        );
      }
      out.push({ type: 'review_flagged', nodeId: found.node.id, flagged: cmd.flagged });
      return null;
    }

    case 'dismiss_card': {
      const card =
        cmd.card === 'intake'
          ? state.intakes[cmd.cardId]
          : cmd.card === 'diagnostic'
            ? state.diagnostics[cmd.cardId]
            : state.quizzes[cmd.cardId];
      if (!card)
        return err('unknown_card', `There is no ${cmd.card} "${cmd.cardId}".`, 'Nothing to close.');
      if (card.dismissed)
        return err('card_closed', `This ${cmd.card} is already closed.`, 'Nothing to do.');
      const done =
        'responses' in card && card.responses
          ? true
          : 'quizId' in card
            ? quizFinished(card)
            : 'diagnosticId' in card && !!card.answers;
      if (done)
        return err(
          'already_answered',
          `This ${cmd.card} is already answered.`,
          'Nothing to close.',
        );
      out.push({ type: 'card_dismissed', card: cmd.card, cardId: cmd.cardId });
      return null;
    }
  }
}

/** The mix-ups the first check showed, each noted on its own topic, so each gets a question. */
function noteShownMixups(after: TutorState, out: Emitter): void {
  for (const node of after.plan?.nodes ?? []) {
    const noted = after.mastery[node.id]?.misconceptions ?? [];
    for (const mixup of node.mixups ?? []) {
      if (!mixup.shown || noted.some((m) => m.id === mixup.id)) continue;
      out.push(
        {
          type: 'misconception_noted',
          nodeId: node.id,
          misconceptionId: mixup.id,
          description: mixup.text,
          shownBy: 'earlier_answer',
        },
        'system',
      );
    }
  }
}

/**
 * A topic that continues one of another tutor chat starts from that topic's
 * estimate as it stands now, unless it already has evidence of its own. The
 * event keeps what was read, so replay never reads the other chat.
 */
function placeCarriedOver(
  before: TutorState,
  after: TutorState,
  out: Emitter,
  otherChats: CommandContext['otherChats'],
): void {
  for (const [nodeId, source] of Object.entries(before.proposal?.carriedOver ?? {})) {
    const from = otherChats?.[source.chatId]?.mastery[source.nodeId];
    if (after.mastery[nodeId]?.evidence.length !== 0 || !isMeasured(from)) continue;
    out.push(
      {
        type: 'evidence_recorded',
        nodeId,
        source: 'placement',
        kind: 'placement',
        setTo: Math.min(CARRIED_MAX, from.confidence),
        note: `Carried over from ${source.topic} in another tutor chat`,
        carriedOver: {
          chatId: source.chatId,
          topic: source.topic,
          estimate: from.confidence,
          studiedAt: from.lastInteraction,
        },
      },
      'system',
    );
  }
}

function checkProposal(state: TutorState, proposalId: string): TutorError | null {
  const pending = state.proposal;
  if (!pending) return err('no_proposal', 'There is no plan proposal waiting.', 'Nothing to do.');
  if (pending.proposalId !== proposalId) {
    return err(
      'stale_proposal',
      'That proposal has been replaced by a newer one.',
      `Respond to the latest proposal, "${pending.proposalId}".`,
    );
  }
  return null;
}

/** The learner says a noted mix-up is behind them: their word is enough. The topic only narrows the search. */
function clearMisconception(
  state: TutorState,
  cmd: { nodeId?: string; misconceptionId: string },
  out: Emitter,
): TutorError | null {
  if (!state.plan) return resolveNode(state, cmd.nodeId, false).error ?? null;
  const wanted = text(cmd.misconceptionId);
  const find = (nodeId: string) =>
    state.mastery[nodeId]?.misconceptions.find((m) => m.id === wanted);
  const nodeId = [cmd.nodeId ?? '', ...state.plan.nodes.map((n) => n.id)].find(find);
  if (!nodeId) {
    return err('unknown_misconception', `There is no misconception "${wanted}".`, 'Nothing to do.');
  }
  if (!openMisconceptions(state, nodeId).some((m) => m.id === wanted)) {
    return err('already_resolved', `"${wanted}" is already cleared up.`, 'Nothing to do.');
  }
  out.push({ type: 'misconception_resolved', nodeId, misconceptionId: wanted });
  return null;
}
