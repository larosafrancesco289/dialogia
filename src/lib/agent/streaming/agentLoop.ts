// Module: agent/streaming/agentLoop
// Responsibility: The visible agent loop a module asks for with `loop: 'agent'`.
// Every round streams into the same reply (successive rounds set off by a blank
// line); when a round calls tools they run, their results go back to the model,
// and the next round streams. The loop ends when the model stops calling tools
// (a round cut off at its token limit counts, and its calls never run), when a
// handler says the turn ends (a card now waits for the user; a handler ending
// it 'after_text' in a turn with no words yet gets one more round, with
// tool_choice 'none', to introduce the card), when a round wrote text and its
// calls only kept records (the reply is written), or at the round cap, whose
// last round is sent with tool_choice 'none'. A turn never ends blank: with no
// word and no card for the person, the model is asked once more, and a turn
// still blank after that fails out loud. Between rounds the tools are read
// again when a module can refresh them, so a call that changed what is
// possible (starting a topic) opens the tools that follow from it; on a model
// that binds its thinking to the tools, the turn's earlier thinking is then
// left out (`forgetStaleThinking`). There is no draft clearing here.

import { cleanStreamedText, type MessageStreamCallbacks } from '@/lib/agent/streamHandlers';
import { API_ERROR_CODES, ApiError } from '@/lib/api/errors';
import { sumUsage } from '@/lib/api/normalizers';
import { applyCacheBreakpoints } from '@/lib/agent/cache';
import { applyToolExecutions, type ToolCallOutcome } from '@/lib/agent/planning/apply';
import { updateMessage } from '@/lib/messages/transcripts';
import { isReplayTool } from '@/lib/tools';
import type { ToolResult } from '@/lib/tools/execution';
import { removeOrphanPendingToolCalls } from '@/lib/turns/runtime';
import type { MessageToolRound, MessageToolRoundCall } from '@/lib/types';
import type { ModelMessage, ToolCall } from '@/lib/agent/types';
import type { StreamDoneExtras } from '@/lib/transport/types';
import {
  captureRound,
  executeStreamCall,
  roundWantsTools,
  type RoundCapture,
} from '@/lib/agent/streaming/streamCall';
import {
  abortError,
  buildResult,
  createUiCallbacks,
  emitPlanResult,
  finalSystemFor,
  forgetStaleThinking,
  markStreamErrors,
  preLogToolCalls,
  refreshSessionTools,
  settleFailedTurn,
  scheduleTools,
  type StreamingTurnResult,
  type TurnSession,
} from '@/lib/agent/streaming/session';

/** Model calls per agent turn; the last one may not call tools. */
export const AGENT_MAX_ROUNDS = 5;

const NOT_RUN: ToolResult = {
  ok: false,
  error: 'This call was not run.',
  hint: 'The tool is not available right now, or its budget for this turn is spent. Carry on without it.',
};

const REPLY_NOT_SHOWN =
  'No full reply has reached the user in this turn. Anything longer you wrote before these calls was not shown to them. Write the whole reply now, as if for the first time, without mentioning this.';

const NOTHING_SHOWN =
  '(From the app, not the user: your turn ended and the user sees nothing. Write your whole reply to their last message now, as plain text, without mentioning this.)';

export async function runAgentLoop(session: TurnSession): Promise<StreamingTurnResult> {
  const { opts } = session;
  const { turn, chatId, assistantMessage, controller } = opts;
  const ui = createUiCallbacks(session);
  const timestamps = turn.get().ui?.messageTimestamps === true;
  const texts: string[] = [];
  const replay = createReplayRecorder();
  const repeats = createRepeatWatch();
  let extras: StreamDoneExtras | undefined;
  // Set when a card went up in a turn with no words yet: one more round, no tools.
  let introducing = false;
  let cardShown = false;

  const playRound = async (round: number, lastRound: boolean) => {
    if (controller.signal.aborted) throw abortError();
    if (round > 1) ui.beginRound();
    // Stream indices restart every round; so does the pre-log bookkeeping.
    session.preLoggedToolIndices.clear();
    const capture = await streamRound(session, ui, round, lastRound);
    extras = { ...capture.extras, usage: sumUsage(extras?.usage, capture.extras?.usage) };
    const text = cleanStreamedText(capture.full || capture.content, timestamps);
    if (text) texts.push(text);
    return { capture, text };
  };

  try {
    let round = 1;
    for (; round <= AGENT_MAX_ROUNDS; round += 1) {
      const lastRound = round === AGENT_MAX_ROUNDS || introducing;
      const { capture, text } = await playRound(round, lastRound);

      // A tool call in the stream counts whatever the finish reason says (some
      // providers report 'stop' alongside calls), unless the round was cut off
      // at its token limit: the turn ends there rather than run a call whose
      // arguments never finished.
      if (lastRound || !roundWantsTools(capture)) break;

      let outcomes = repeats.check(session.convo, await runToolRound(session, round, capture));
      const ending = turnEnding(outcomes, text, capture.toolCalls.length);
      cardShown ||= ending !== undefined && outcomes.some((outcome) => outcome.endsTurn);
      introducing = ending === 'after_text' && !texts.some(Boolean);
      if (introducing) outcomes = askForIntroduction(session.convo, outcomes);
      else if (!ending && outcomes.length > 0 && outcomes.every((outcome) => outcome.quiet)) {
        outcomes = askForReply(session.convo, outcomes);
      }
      replay.record(text, outcomes);
      storeToolRounds(session, replay.rounds());
      if (ending === 'now' || (ending === 'after_text' && !introducing)) break;
      // What the calls changed may change what the model can call next.
      refreshSessionTools(session);
    }

    // A refusal says why on its own, and must not be asked to try again.
    const blank = () =>
      !cardShown && !texts.some((text) => text.trim()) && extras?.finishReason !== 'content_filter';
    if (blank()) {
      session.convo.push({ role: 'user', content: NOTHING_SHOWN });
      await playRound(round + 1, true);
      if (blank()) throw new ApiError({ code: API_ERROR_CODES.EMPTY_REPLY });
    }
  } catch (error) {
    await settleFailedTurn(session, ui, error);
    throw error;
  }

  removeOrphanPendingToolCalls({ set: turn.set, chatId, messageId: assistantMessage.id });
  const finalSystem = finalSystemFor(session);
  emitPlanResult(session, finalSystem);
  await ui.onDone?.(texts.join('\n\n'), extras);
  return buildResult(session, finalSystem);
}

async function streamRound(
  session: TurnSession,
  ui: MessageStreamCallbacks,
  round: number,
  lastRound: boolean,
): Promise<RoundCapture> {
  const { callbacks, round: capture } = captureRound({
    forward: ui,
    onToolCallDelta: lastRound ? undefined : (deltas) => preLogToolCalls(session, deltas),
  });
  const streamError = markStreamErrors(callbacks);
  forgetStaleThinking(session, session.convo, session.tools);
  try {
    await executeStreamCall(session.call, {
      messages: applyCacheBreakpoints(session.convo),
      tools: session.tools,
      toolChoice: lastRound ? 'none' : 'auto',
      callbacks,
      round: round - 1,
    });
  } catch (error) {
    throw streamError(error);
  }
  return capture;
}

/**
 * Records the round in the conversation, runs what the scheduler allows, and
 * answers every call the model made: a call the scheduler dropped gets an error
 * result, so the model hears why instead of meeting an unanswered call.
 */
async function runToolRound(
  session: TurnSession,
  round: number,
  capture: RoundCapture,
): Promise<ToolCallOutcome[]> {
  const { opts, convo } = session;
  const { chat, chatId, assistantMessage, userContent, controller, turn } = opts;
  const calls = capture.toolCalls;
  const scheduled = scheduleTools(session, calls);

  convo.push({
    role: 'assistant',
    content: capture.full || capture.content || '',
    tool_calls: calls,
    ...(capture.reasoningDetails !== undefined
      ? { reasoning_details: capture.reasoningDetails }
      : {}),
  });

  const outcomes: ToolCallOutcome[] = [];
  session.state = await applyToolExecutions({
    scheduled,
    round,
    convo,
    context: {
      chat,
      chatId,
      assistantMessage,
      userContent,
      searchProvider: session.searchProvider,
      controller,
      set: turn.set,
      get: turn.get,
      persistMessage: turn.persistMessage,
    },
    state: session.state,
    agentLoop: true,
    onOutcome: (outcome) => outcomes.push(outcome),
  });

  const ran = new Set(scheduled);
  for (const call of calls) {
    if (ran.has(call)) continue;
    convo.push({
      role: 'tool',
      name: call.function.name,
      tool_call_id: call.id,
      content: JSON.stringify(NOT_RUN),
    });
  }

  // Pre-logged entries for calls the scheduler dropped would stay "pending"
  // in the ledger forever; executed calls have resolved by now.
  removeOrphanPendingToolCalls({ set: turn.set, chatId, messageId: assistantMessage.id });
  return outcomes;
}

// ── Ending the turn ─────────────────────────────────────────────────────────

/** Fewer words than this, or a closing colon, reads as a lead-in to the calls, not a reply. */
const REPLY_MIN_WORDS = 12;

const readsAsReply = (text: string) =>
  !/:\s*$/.test(text) && text.trim().split(/\s+/).length >= REPLY_MIN_WORDS;

/**
 * How the round's calls end the turn: now, once it has text, or not at all. A
 * round that wrote its reply and made only quiet calls, all run, has replied:
 * asking again would only invite the same reply a second time. A line that
 * only leads into the calls ("Good, let me note that.") is not a reply, so
 * the model goes on to write one.
 */
function turnEnding(
  outcomes: ToolCallOutcome[],
  text: string,
  calls: number,
): 'now' | 'after_text' | undefined {
  if (outcomes.some((outcome) => outcome.endsTurn === true)) return 'now';
  if (outcomes.some((outcome) => outcome.endsTurn === 'after_text')) return 'after_text';
  const replied = readsAsReply(text) && outcomes.length === calls && outcomes.every((o) => o.quiet);
  return replied ? 'now' : undefined;
}

/**
 * The turn put something in front of the user without a word: the calls that
 * end it after text answer with their `contentBeforeText`, which asks the
 * model to introduce what it showed in the one round still to come.
 */
function askForIntroduction(convo: ModelMessage[], outcomes: ToolCallOutcome[]): ToolCallOutcome[] {
  return outcomes.map((outcome) => {
    if (outcome.endsTurn !== 'after_text' || !outcome.contentBeforeText) return outcome;
    const content = outcome.contentBeforeText;
    const message = convo.find(
      (entry) => entry.role === 'tool' && entry.tool_call_id === outcome.call.id,
    );
    if (message) message.content = content;
    return { ...outcome, content };
  });
}

/**
 * A round that only kept records, with no reply beside them. Some models write
 * the reply before such calls and the provider returns it as thinking, so the
 * person never sees it while the model takes it as sent: the last result says so.
 */
function askForReply(convo: ModelMessage[], outcomes: ToolCallOutcome[]): ToolCallOutcome[] {
  const last = outcomes[outcomes.length - 1];
  const content = JSON.stringify({ ...parseResult(last.content), reply: REPLY_NOT_SHOWN });
  const message = convo.find(
    (entry) => entry.role === 'tool' && entry.tool_call_id === last.call.id,
  );
  if (message) message.content = content;
  return [...outcomes.slice(0, -1), { ...last, content }];
}

// ── Repeated failures ───────────────────────────────────────────────────────

/**
 * A model that meets an error sometimes sends the identical call again, round
 * after round, until the cap. A failed call repeated verbatim in a later round
 * of the same turn gets its result marked as such, so the model reads that
 * retrying unchanged cannot work.
 */
function createRepeatWatch() {
  const failed = new Set<string>();
  return {
    check(convo: ModelMessage[], outcomes: ToolCallOutcome[]): ToolCallOutcome[] {
      const failedNow: string[] = [];
      const checked = outcomes.map((outcome) => {
        const result = parseResult(outcome.content);
        if (!result || result.ok !== false) return outcome;
        const name = outcome.call.function.name;
        const key = `${name}\u0000${canonicalArguments(outcome.call.function.arguments)}`;
        failedNow.push(key);
        if (!failed.has(key)) return outcome;
        const content = JSON.stringify({
          ...result,
          repeated: `This call is identical to one that already failed this turn. Change what the hint names, or stop calling ${name} this turn.`,
        });
        const message = convo.find(
          (entry) => entry.role === 'tool' && entry.tool_call_id === outcome.call.id,
        );
        if (message) message.content = content;
        return { ...outcome, content };
      });
      for (const key of failedNow) failed.add(key);
      return checked;
    },
  };
}

function parseResult(content: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(content);
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

/** Arguments compared by value, so key order and whitespace do not hide a repeat. */
function canonicalArguments(raw: string | undefined): string {
  const sortKeys = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sortKeys);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]),
    );
  };
  try {
    return JSON.stringify(sortKeys(JSON.parse(raw || '{}')));
  } catch {
    return (raw ?? '').trim();
  }
}

// ── Replay ──────────────────────────────────────────────────────────────────

/**
 * Collects the rounds later turns replay. Only calls to tools registered with
 * `replay: true` are kept; the text of a round with none of them joins the next
 * kept round, so the stored texts always read, in order, as a prefix of the
 * message content.
 */
function createReplayRecorder() {
  const rounds: MessageToolRound[] = [];
  let carried: string[] = [];
  return {
    record(text: string, outcomes: ToolCallOutcome[]) {
      const calls = outcomes
        .filter((outcome) => isReplayTool(outcome.call.function.name))
        .map(toReplayCall);
      if (calls.length === 0) {
        if (text) carried.push(text);
        return;
      }
      rounds.push({ text: [...carried, text].filter(Boolean).join('\n\n'), calls });
      carried = [];
    },
    rounds: () => rounds.slice(),
  };
}

function toReplayCall(outcome: ToolCallOutcome): MessageToolRoundCall {
  const call: ToolCall = outcome.call;
  return {
    id: call.id,
    name: call.function.name,
    arguments: outcome.replay?.arguments
      ? JSON.stringify(outcome.replay.arguments)
      : call.function.arguments || '{}',
    result: outcome.replay?.result ? JSON.stringify(outcome.replay.result) : outcome.content,
  };
}

/** Kept on the message as the loop goes, so a checkpoint or a stop keeps them too. */
function storeToolRounds(session: TurnSession, rounds: MessageToolRound[]): void {
  if (rounds.length === 0) return;
  const { turn, chatId, assistantMessage } = session.opts;
  turn.set((store) =>
    updateMessage(store, chatId, assistantMessage.id, (msg) => ({ ...msg, toolRounds: rounds })),
  );
}
