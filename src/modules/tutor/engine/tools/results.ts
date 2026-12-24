// Module: tutor engine tool results
// Responsibility: what the model reads back after a tool call: compact state after success, the structured error after a refusal, and a card's introduction round.

import type { LearningPlanNode } from '@/lib/types';
import type { TutorError, TutorToolCommand, TutorToolName } from '@/modules/tutor/engine/commands';
import type { TutorEvent } from '@/modules/tutor/engine/events';
import { nextReadyNode } from '@/modules/tutor/engine/plan';
import { shownCount, topicChecklist } from '@/modules/tutor/engine/checklist';
import { remainingBudgets, type TutorState } from '@/modules/tutor/engine/state';
import { TOOL_ENDS_TURN } from '@/modules/tutor/engine/tools/definitions';

const CARD_NAMES: Partial<Record<TutorToolName, string>> = {
  ask_intake: 'Your intake questions are',
  give_diagnostic: 'Your diagnostic is',
  give_quiz: 'Your quiz is',
  propose_plan: 'Your plan proposal is',
};

/**
 * What a card's call reads when the tutor put it up without writing a word:
 * the turn gets one more round, without tools, for the introduction every
 * card needs. Only cards (tools that end the turn) have one.
 */
export function cardIntroduction(name: TutorToolName, result: ToolResult): ToolResult | undefined {
  const card = CARD_NAMES[name];
  if (!card || !TOOL_ENDS_TURN[name]) return undefined;
  return {
    ...result,
    note: `${card} on the learner's screen now, below your reply, but you have not written anything this turn. Write one or two sentences introducing it: what it is for and what to do with it. Do not call tools, and do not repeat its questions or hint at answers.`,
  };
}

export type ToolResult = Record<string, unknown>;

export function tutorToolError(error: TutorError): ToolResult {
  return { ok: false, error: error.code, message: error.message, hint: error.hint };
}

/**
 * A result with what parsing ignored or corrected, so the model knows what
 * did not count, ahead of anything the engine itself set aside.
 */
export function withAdjustments(result: ToolResult, adjusted: readonly string[] | undefined) {
  if (!adjusted?.length) return result;
  const engine = Array.isArray(result.adjusted) ? result.adjusted : [];
  return { ...result, adjusted: [...adjusted, ...engine] };
}

function topicSummary(state: TutorState, node: LearningPlanNode) {
  const { shown, total } = shownCount(state, node);
  return { id: node.id, shown: `${shown} of ${total}` };
}

/**
 * What the model reads back after a successful call: the state it needs to
 * carry on, never an answer key.
 */
export function tutorToolResult(
  name: TutorToolName,
  before: TutorState,
  after: TutorState,
  events: readonly TutorEvent[],
  command?: TutorToolCommand,
): ToolResult {
  const event = events[0];
  switch (name) {
    case 'ask_intake':
      return {
        ok: true,
        shown: 'intake',
        note: 'The learner sees your questions. Wait for their answers.',
      };
    case 'give_diagnostic':
      return {
        ok: true,
        shown: 'diagnostic',
        diagnosticsLeft: remainingBudgets(after).diagnosticsLeft,
        note: 'The learner sees the diagnostic. The engine scores it when they submit.',
      };
    case 'give_quiz': {
      const given = event?.type === 'quiz_given' ? event : undefined;
      if (given?.review) {
        return {
          ok: true,
          shown: 'quiz',
          topic: given.nodeId,
          refresher: true,
          note: 'The learner sees the refresher. The engine grades each answer; the topic stays done.',
        };
      }
      return {
        ok: true,
        shown: 'quiz',
        topic: after.currentNodeId,
        quizzesLeft: remainingBudgets(after).quizzesLeft,
        note: 'The learner sees the quiz. The engine grades each answer.',
      };
    }
    case 'propose_plan': {
      const proposal = after.proposal;
      const previous = new Set(before.plan?.nodes.map((n) => n.id) ?? []);
      const ids = proposal?.plan.nodes.map((n) => n.id) ?? [];
      const carried = proposal?.carriedOver ?? {};
      // The proposal's topics are the call's, in order.
      const carriedAlready = (from: { chatId: string; topic: string }) =>
        Object.values(carried).some(
          (source) =>
            source.chatId === from.chatId &&
            source.topic.trim().toLowerCase() === from.topic.trim().toLowerCase(),
        );
      const dropped =
        command?.type === 'propose_plan'
          ? command.nodes.flatMap(({ carriedFrom: from }, i) =>
              from && !carried[ids[i]]
                ? [
                    carriedAlready(from)
                      ? `ignored topics.${i}.carriedFrom: "${from.topic}" already carries over to an earlier topic here, and one earlier topic carries to one topic; it starts like any other topic`
                      : `ignored topics.${i}.carriedFrom: no topic "${from.topic}" studied in the tutor chat [${from.chatId}]; it starts like any other topic`,
                  ]
                : [],
            )
          : [];
      return {
        ok: true,
        shown: 'plan_proposal',
        revision: proposal?.revision ?? false,
        topics: ids,
        ...(previous.size ? { keepsProgressFor: ids.filter((id) => previous.has(id)) } : {}),
        ...(Object.keys(carried).length
          ? {
              carriedOver: Object.fromEntries(
                Object.entries(carried).map(([id, source]) => [id, source.topic]),
              ),
              carriedOverNote:
                'What they showed there ticks nothing here: check it with a question or two of its own.',
            }
          : {}),
        ...(dropped.length ? { adjusted: dropped } : {}),
        ...closedCard(events),
        note: 'The learner sees the proposal and will approve or decline it.',
      };
    }
    case 'complete_topic': {
      const nodeId = event?.type === 'topic_completed' ? event.nodeId : '';
      const node = after.plan?.nodes.find((n) => n.id === nodeId);
      const next = after.phase === 'interlude' ? nextReadyNode(after.plan)?.id : undefined;
      const skipped = event?.type === 'topic_completed' && event.how === 'skipped';
      const mixups = node ? topicChecklist(after, node).mixups : [];
      // The answer being replied to is not marked yet, and may clear one.
      const leftOpen = mixups
        .filter((line) => line.noted && !line.settled && (skipped || line.left))
        .map((line) => line.text);
      return {
        ok: true,
        phase: after.phase,
        completed: nodeId,
        ...(next ? { nextInPlan: next } : {}),
        ...(leftOpen.length
          ? {
              leftOpen,
              leftOpenNote:
                'These misconceptions stay open: do not say the learner has got past them. Test each in the next topic wherever its work touches them.',
            }
          : {}),
        note:
          after.phase === 'complete'
            ? 'Every topic in the plan is done.'
            : 'The learner now sees a chapter break under your reply that asks what comes next: go on, more practice, or edit the plan. If your reply before this call already said what they can now do, write nothing more and end your turn; otherwise close the topic with a short line on what they can now do and end your turn. Either way, do not list those choices or ask which they want, and do not start the next topic in this reply.',
      };
    }
    case 'start_topic': {
      const node = after.plan?.nodes.find((n) => n.id === after.currentNodeId);
      return {
        ok: true,
        phase: after.phase,
        topic: node
          ? { ...topicSummary(after, node), name: node.name, objectives: node.objectives }
          : undefined,
        ...(events.length ? {} : { note: 'It was already in progress; nothing changed.' }),
      };
    }
  }
}

/** The unanswered card a plan proposal closed, if any. */
function closedCard(events: readonly TutorEvent[]): { closed?: string; closedNote?: string } {
  const dismissed = events.find((e) => e.type === 'card_dismissed');
  if (dismissed?.type !== 'card_dismissed') return {};
  return { closed: dismissed.card, closedNote: `The unanswered ${dismissed.card} card is closed.` };
}
