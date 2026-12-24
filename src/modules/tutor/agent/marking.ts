// Module: tutor agent marking
// Responsibility: after a reply, has the learner's typed answer marked against the checklist and
// hands the mark to the engine. The reply never waits for it, and a failure marks nothing.

import { getChatCompletion } from '@/lib/agent/pipelineClient';
import { logger } from '@/lib/logger';
import { getMessagesForChat } from '@/lib/messages/transcripts';
import { resolveDynamicModelId } from '@/lib/models/dynamicDefaults';
import type { ModuleAfterReplyArgs } from '@/lib/modules';
import { enforceZdrGate } from '@/lib/policy/runtime';
import { isZdrAllowedCached } from '@/lib/policy/zdr/cache';
import { ANTHROPIC_ENDPOINT_ID, OPENROUTER_ENDPOINT_ID } from '@/lib/transport/endpoints';
import type { Message } from '@/lib/types';
import {
  fold,
  goalLine,
  topicChecklist,
  type AppCommand,
  type LineRef,
  type MixupRef,
  type TutorState,
} from '@/modules/tutor/engine';
import {
  markerMessages,
  parseMark,
  type MarkerInput,
  type MarkerLine,
} from '@/modules/tutor/agent/marker';
import { tutorStore } from '@/modules/tutor/store/access';

const MARKER_FAMILY = '~anthropic/claude-haiku-latest';
/** The marker where Claude Haiku can be reached: the model and effort it was tested with. */
const MARKER_PINS: Record<string, string> = {
  [OPENROUTER_ENDPOINT_ID]: 'anthropic/claude-haiku-5.5',
  [ANTHROPIC_ENDPOINT_ID]: 'anthropic-direct/claude-haiku-5-5',
};
const MARK_MAX_TOKENS = 6000;
const MARK_TIMEOUT_MS = 30_000;
/** How long the next reply waits for a mark still on its way. */
const NEXT_REPLY_WAITS_MS = 3_000;

/** The checklist as the marker sees it, and what each of its short ids stands for. */
type MarkerList = {
  nodeId: string;
  lines: MarkerLine[];
  skills: Map<string, LineRef>;
  mixups: Map<string, MixupRef>;
};

/** The topic in progress, the skill they came for, and any mix-up they have shown elsewhere. */
export function markerList(state: TutorState): MarkerList | undefined {
  const current = state.plan?.nodes.find((node) => node.id === state.currentNodeId);
  if (!state.plan || !current) return undefined;
  const list: MarkerList = {
    nodeId: current.id,
    lines: [],
    skills: new Map(),
    mixups: new Map(),
  };
  const own = topicChecklist(state, current);
  const goal = goalLine(state);
  const skills = goal && goal.nodeId !== current.id ? [...own.skills, goal] : own.skills;
  skills.forEach((line, i) => {
    list.skills.set(`s${i + 1}`, line.ref);
    list.lines.push({ id: `s${i + 1}`, kind: 'skill', text: line.text });
  });
  const elsewhere = state.plan.nodes
    .filter((node) => node.id !== current.id)
    .flatMap((node) => topicChecklist(state, node).mixups)
    .filter((line) => line.noted && !line.settled);
  [...own.mixups, ...elsewhere].forEach((line, i) => {
    list.mixups.set(`m${i + 1}`, line.ref);
    list.lines.push({ id: `m${i + 1}`, kind: 'mixup', text: line.text });
  });
  return list;
}

/** What the learner typed before a reply, and what it answers, when it can be an answer at all. */
export function typedAnswer(messages: readonly Message[], replyId: string) {
  const at = messages.findIndex((message) => message.id === replyId);
  const [asked, answer] = [messages[at - 2], messages[at - 1]];
  // A line the app wrote for a press of a button is no answer.
  if (answer?.role !== 'user' || answer.ledger || !answer.content.trim()) return undefined;
  if (asked?.role !== 'assistant' || !asked.content.trim()) return undefined;
  return { question: asked.content, answer: answer.content };
}

/** The exchange a reply closed: what was asked, what the learner typed, what came back. */
export function markedExchange(
  messages: readonly Message[],
  replyId: string,
): (Omit<MarkerInput, 'lines'> & { reply: string }) | undefined {
  const reply = messages.find((message) => message.id === replyId)?.content;
  const typed = typedAnswer(messages, replyId);
  return typed && reply?.trim() ? { ...typed, reply } : undefined;
}

async function markerModel({ modelId, auth, store }: ModuleAfterReplyArgs) {
  const endpointId = auth.endpoint.id;
  const pin = MARKER_PINS[endpointId];
  if (!pin) return { model: modelId };
  const { models, ui } = store.get();
  const own = models.filter((model) => model.endpointId === endpointId);
  const newest = resolveDynamicModelId(MARKER_FAMILY, own);
  const model = own.some((one) => one.id === newest) ? newest : pin;
  const allowed = await enforceZdrGate(ui, [model], async (id) =>
    isZdrAllowedCached(id, store.get),
  );
  return allowed ? { model, reasoningEffort: 'high' as const } : { model: modelId };
}

async function requestMark(args: ModuleAfterReplyArgs, input: MarkerInput) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MARK_TIMEOUT_MS);
  try {
    const response = await getChatCompletion(args.pipeline)({
      auth: args.auth,
      ...(await markerModel(args)),
      messages: markerMessages(input),
      maxTokens: MARK_MAX_TOKENS,
      zdrOnly: args.store.get().ui.zdrOnly === true,
      signal: controller.signal,
    });
    const content = response.choices?.[0]?.message?.content;
    const text = Array.isArray(content)
      ? content.map((block) => ('text' in block ? String(block.text ?? '') : '')).join('')
      : (content ?? '');
    return parseMark(text, input.lines);
  } finally {
    clearTimeout(timer);
  }
}

async function markReply(args: ModuleAfterReplyArgs): Promise<void> {
  const { chatId, messageId, store } = args;
  const tutor = tutorStore(store.get);
  const messages = getMessagesForChat(store.get(), chatId);
  const exchange = markedExchange(messages, messageId);
  // Set on every reply the tutor composed, and only on those.
  const seen = messages.find((message) => message.id === messageId)?.tutorSeq;
  if (!tutor || !exchange || seen == null) return;
  const { events } = await tutor.ensureTutorSession(chatId);
  // As it stood when they answered: this reply may have closed the topic since.
  const list = markerList(fold(events.filter((event) => event.seq <= seen)));
  if (!list) return;
  const mark = await requestMark(args, { ...exchange, lines: list.lines });
  if (!mark || mark.result === 'none') return;
  // Written again meanwhile: that reply is marked on its own.
  const now = markedExchange(getMessagesForChat(store.get(), chatId), messageId);
  if (now?.reply !== exchange.reply || now.answer !== exchange.answer) return;
  const refs = (ids: string[]) => ids.flatMap((id) => list.mixups.get(id) ?? []);
  const line = mark.line ? list.skills.get(mark.line) : undefined;
  const command: AppCommand = {
    by: 'app',
    type: 'mark_answer',
    nodeId: list.nodeId,
    ...(line ? { line } : {}),
    result: mark.result,
    helped: mark.helped,
    quote: exchange.answer,
    tested: refs(mark.tested),
    shown: refs(mark.mixups),
    ...(mark.newMixup ? { newMixup: mark.newMixup } : {}),
  };
  await tutor.dispatchTutor(chatId, command, { by: 'app', messageId });
}

const marking = new Map<string, Promise<void>>();

/** Starts marking the answer a finished reply was to. */
export function markAfterReply(args: ModuleAfterReplyArgs): void {
  const work = markReply(args)
    .catch((error) => logger.warn('An answer could not be marked', error))
    .finally(() => {
      if (marking.get(args.chatId) === work) marking.delete(args.chatId);
    });
  marking.set(args.chatId, work);
}

/** The chat's mark still on its way, waited for up to `ms`. */
export async function markSettled(chatId: string, ms = NEXT_REPLY_WAITS_MS): Promise<void> {
  const work = marking.get(chatId);
  if (!work) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([work, new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)))]);
  clearTimeout(timer);
}
