// Module: tutor engine tools
// Responsibility: which tutor tools exist in a state, their JSON-schema definitions, argument parsing into commands, and compact results.

import type { ToolDefinition } from '@/lib/transport/contracts';
import { gateTutorTool, type TutorToolName } from '@/modules/tutor/engine/commands';
import type { TutorFlags } from '@/modules/tutor/engine/flags';
import { renderStateBlock, type RenderOptions } from '@/modules/tutor/engine/render';
import type { TutorState } from '@/modules/tutor/engine/state';
import { TUTOR_TOOLS, TUTOR_TOOL_NAMES } from '@/modules/tutor/engine/tools/definitions';

export {
  TOOL_ENDS_TURN,
  TOOL_KEEPS_RECORD,
  TUTOR_TOOLS,
  TUTOR_TOOL_NAMES,
} from '@/modules/tutor/engine/tools/definitions';
export * from '@/modules/tutor/engine/tools/parse';
export * from '@/modules/tutor/engine/tools/results';

/** Every tutor tool, as each request of a lesson offers them. */
export const TUTOR_TOOL_DEFINITIONS: ToolDefinition[] = TUTOR_TOOL_NAMES.map(
  (name) => TUTOR_TOOLS[name],
);

/** Exactly the tools `decide` would not refuse on phase, open card, flags or budget. */
export function availableTutorTools(state: TutorState, flags: TutorFlags): TutorToolName[] {
  return TUTOR_TOOL_NAMES.filter((name) => gateTutorTool(state, flags, name) === null);
}

const NOTE_TAG = 'tutor_state';

/**
 * The state block as it reaches the model: the tools open now, then the state,
 * in a tag that tells the app's words from the learner's, which follow it in
 * the same message (item 3 of the tutor's prompt says so).
 */
export function tutorStateNote(state: TutorState, options: RenderOptions): string {
  const open = availableTutorTools(state, options.flags).join(', ');
  return [
    `<${NOTE_TAG}>`,
    renderStateBlock(state, options),
    `Tools open as this turn starts: ${open}. The others are refused for now; completing or starting a topic changes which are open.`,
    `</${NOTE_TAG}>`,
  ].join('\n');
}

/** The state inside a message `tutorStateNote` went out with, for the tooling that checks it. */
export function readTutorStateNote(text: string): string | undefined {
  const [, note] = text.split(`<${NOTE_TAG}>\n`);
  return note?.split(`\n</${NOTE_TAG}>`)[0];
}
