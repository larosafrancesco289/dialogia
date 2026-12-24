// Module: tutor engine app commands
// Responsibility: `decide` for what the app does itself: beginning a plan the learner is already working on, and a typed answer it had marked: the mark itself, the evidence behind it, and the mix-ups it shows or clears.

import { topicChecklist } from '@/modules/tutor/engine/checklist';
import type { MixupRef } from '@/modules/tutor/engine/events';
import { apply } from '@/modules/tutor/engine/fold';
import { slugify, uniqueId } from '@/modules/tutor/engine/plan';
import { approvePlan } from '@/modules/tutor/engine/commands/learner';
import { ANSWER_WEIGHTS, HELPED_WEIGHTS } from '@/modules/tutor/engine/rules';
import type { TutorState } from '@/modules/tutor/engine/state';
import { err, shorten, text, type Emitter } from '@/modules/tutor/engine/commands/shared';
import type {
  AppCommand,
  CommandContext,
  MarkAnswer,
  TutorError,
} from '@/modules/tutor/engine/commands/types';

const QUOTE_MAX = 160;

const KIND = { right: 'applied', partly: 'partial', wrong: 'struggled' } as const;

/** The description of a mix-up a topic expects or already holds. */
function mixupText(state: TutorState, ref: MixupRef): string | undefined {
  const node = state.plan?.nodes.find((n) => n.id === ref.nodeId);
  return (
    state.mastery[ref.nodeId]?.misconceptions.find((m) => m.id === ref.mixupId)?.description ??
    node?.mixups?.find((m) => m.id === ref.mixupId)?.text
  );
}

export function decideApp(
  state: TutorState,
  cmd: AppCommand,
  ctx: CommandContext,
  out: Emitter,
): TutorError | null {
  return cmd.type === 'start_plan'
    ? approvePlan(state, cmd.proposalId, ctx, out)
    : markAnswer(state, cmd, ctx, out);
}

function markAnswer(
  state: TutorState,
  cmd: MarkAnswer,
  ctx: CommandContext,
  out: Emitter,
): TutorError | null {
  const plan = state.plan;
  if (!plan) return err('no_plan', 'There is no approved plan yet.', 'Nothing to mark.');
  if (ctx.messageId && state.marks.some((mark) => mark.turn === ctx.messageId)) {
    return err('already_recorded', 'This answer is already marked.', 'Nothing to do.');
  }
  const line = plan.nodes.some(
    (n) => n.id === cmd.line?.nodeId && n.objectives.includes(cmd.line.objective),
  )
    ? cmd.line
    : undefined;
  const nodeId = line?.nodeId ?? cmd.nodeId;
  const node = plan.nodes.find((n) => n.id === nodeId);
  if (!node) return err('unknown_node', 'That topic is no longer in the plan.', 'Nothing to mark.');

  const known = (refs: MixupRef[]) => refs.filter((ref) => mixupText(state, ref) != null);
  const answered = cmd.result !== 'right' && cmd.result !== 'unsure';
  const shown = !answered ? [] : known(cmd.shown);
  const belief = text(cmd.newMixup);
  if (belief && answered) {
    const taken = [...(state.mastery[nodeId]?.misconceptions ?? []), ...(node.mixups ?? [])].map(
      (m) => m.id,
    );
    shown.push({ nodeId, mixupId: uniqueId(slugify(belief), new Set(taken)) });
  }
  const quote = shorten(cmd.quote, QUOTE_MAX);
  let after = apply(
    state,
    out.push({
      type: 'answer_marked',
      nodeId: cmd.nodeId,
      ...(line ? { line } : {}),
      result: cmd.result,
      helped: cmd.helped,
      quote,
      tested: known(cmd.tested),
      shown,
    }),
  );

  // Not knowing is a turn spent on the line, not evidence about it.
  if (cmd.result === 'unsure') return null;
  const kind = KIND[cmd.result];
  const weight = (cmd.helped ? HELPED_WEIGHTS : ANSWER_WEIGHTS)[kind];
  out.push({
    type: 'evidence_recorded',
    nodeId,
    source: 'observation',
    kind,
    // An answer that shows a mix-up earns nothing on its topic.
    weight: shown.length ? Math.min(0, weight) : weight,
    note: quote,
    ...(cmd.helped ? { helped: true } : {}),
  });
  for (const ref of shown) {
    out.push({
      type: 'misconception_noted',
      nodeId: ref.nodeId,
      misconceptionId: ref.mixupId,
      description: mixupText(state, ref) ?? belief,
    });
  }

  after = out.events.slice(1).reduce(apply, after);
  for (const node of plan.nodes) {
    for (const mixup of topicChecklist(after, node).mixups) {
      const open = after.mastery[node.id]?.misconceptions.some(
        (m) => m.id === mixup.ref.mixupId && !m.resolved,
      );
      if (open && mixup.status === 'shown') {
        out.push({
          type: 'misconception_resolved',
          nodeId: node.id,
          misconceptionId: mixup.ref.mixupId,
        });
      }
    }
  }
  return null;
}
