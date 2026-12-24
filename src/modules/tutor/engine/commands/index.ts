// Module: tutor engine commands
// Responsibility: `decide` and `step`. This directory is the only place a tutor rule or precondition is checked: the gate (gate.ts), then the tutor's half (tutor.ts) or the learner's (learner.ts), or the app's own marking (app.ts). Commands in, events or a structured error out.

import { apply } from '@/modules/tutor/engine/fold';
import type { TutorState } from '@/modules/tutor/engine/state';
import { decideLearner } from '@/modules/tutor/engine/commands/learner';
import { decideApp } from '@/modules/tutor/engine/commands/app';
import { Emitter } from '@/modules/tutor/engine/commands/shared';
import { decideTutor } from '@/modules/tutor/engine/commands/tutor';
import type {
  CommandContext,
  DecideResult,
  StepResult,
  TutorCommand,
} from '@/modules/tutor/engine/commands/types';

export { gateTutorTool } from '@/modules/tutor/engine/commands/gate';
export type * from '@/modules/tutor/engine/commands/types';

export function decide(
  state: TutorState,
  command: TutorCommand,
  ctx: CommandContext,
): DecideResult {
  const out = new Emitter(state, ctx, command.by === 'app' ? 'system' : command.by);
  const error =
    command.by === 'tutor'
      ? decideTutor(state, command, ctx, out)
      : command.by === 'app'
        ? decideApp(state, command, ctx, out)
        : decideLearner(state, command, ctx, out);
  return error ? { ok: false, error } : { ok: true, events: out.events };
}

/** The other tutor chats `decide` reads for this command, to be given as `ctx.otherChats`. */
export function otherChatsRead(state: TutorState, command: TutorCommand): string[] {
  const ids =
    command.type === 'propose_plan'
      ? command.nodes.flatMap((node) => (node.carriedFrom ? [node.carriedFrom.chatId] : []))
      : command.type === 'approve_plan' || command.type === 'start_plan'
        ? Object.values(state.proposal?.carriedOver ?? {}).map((source) => source.chatId)
        : [];
  return [...new Set(ids)];
}

/** `decide`, then fold the new events in. */
export function step(state: TutorState, command: TutorCommand, ctx: CommandContext): StepResult {
  const result = decide(state, command, ctx);
  if (!result.ok) return result;
  return { ok: true, events: result.events, state: result.events.reduce(apply, state) };
}
