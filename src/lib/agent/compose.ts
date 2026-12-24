// Module: agent/compose
// Responsibility: Build per-turn request payload pieces (system, messages, tools, plugins, routing)
// by inspecting chat state, UI preferences, and prepared attachments.

import { buildChatCompletionMessages } from '@/lib/agent/prompt-builder';
import { composePlugins } from '@/lib/agent/request';
import { getSearchToolDefinition } from '@/lib/search';
import { isNativeSearchMode, NATIVE_SEARCH_MODE } from '@/lib/search/providers/types';
import type {
  ComposeTurnArgs,
  ModelContentBlock,
  ModelMessage,
  ToolDefinition,
  TurnComposition,
} from '@/lib/agent/types';
import { combineSystem } from '@/lib/agent/system';
import { loadModuleRuntimes } from '@/lib/modules';
import type { Message } from '@/lib/types';
import { buildSearchDateNotice, buildToolPreamble } from '@/lib/agent/prompts/toolPreamble';
import { buildTimestampNotice } from '@/lib/agent/prompts/timestamps';
import { buildMemoryPreamble } from '@/lib/memory/prompt';
import { memoryOnInChat } from '@/lib/memory/notebook';
import { MEMORY_TOOLS } from '@/lib/tools/definitions/memory';
import { isToolCallingSupported } from '@/lib/models/capabilities';

export async function composeTurn({
  chat,
  ui,
  settings,
  modelIndex,
  prior,
  newUser,
  attachments,
  store,
}: ComposeTurnArgs): Promise<TurnComposition> {
  const searchEnabled = settings.searchEnabled;

  const searchProvider = settings.searchProvider || NATIVE_SEARCH_MODE;
  // Tool-based search means real web_search/web_fetch tool calls; native search
  // is a request-body flag the provider handles on its own.
  const toolSearch = searchEnabled && !isNativeSearchMode(searchProvider);

  const priorMessages = prior ?? [];
  const preparedAttachments = attachments ?? newUser?.attachments ?? [];

  // The system prompt holds only what stays the same from turn to turn; what a
  // module says of this turn alone (the tutor's state) goes with the latest message.
  const stablePreambles: string[] = [];
  const turnNotes: string[] = [];
  if (settings.timestampsEnabled) {
    stablePreambles.push(buildTimestampNotice());
  }
  if (searchEnabled) {
    // Stable within a day; grounds the model in the real date so it trusts
    // post-cutoff facts enough to search instead of denying them.
    stablePreambles.push(buildSearchDateNotice());
    if (toolSearch) stablePreambles.push(buildToolPreamble());
  }

  // Memory rides along in every chat that has it on. Its tools go only to a
  // model known to call tools: a user's own server that did not say so would
  // reject every request over them, so there memory is read-only.
  const memory = store?.get().memory;
  const memoryOn = !!memory?.loaded && memoryOnInChat(ui, chat);
  const canWrite = memoryOn && isToolCallingSupported(settings.modelMeta);
  if (memoryOn) {
    stablePreambles.push(
      buildMemoryPreamble(memory, { sensitive: ui?.memorySensitive !== false, canWrite }),
    );
  }
  const memoryTools: ToolDefinition[] = canWrite ? MEMORY_TOOLS : [];

  const searchTools: ToolDefinition[] = [
    ...(toolSearch ? getSearchToolDefinition(searchProvider) : []),
    ...memoryTools,
  ];
  const moduleTools: ToolDefinition[] = [];
  let modulesReplaceBaseSystem = false;
  let modulesRequestAgentLoop = false;
  let messagePatch: Partial<Message> | undefined;
  for (const runtime of await loadModuleRuntimes()) {
    const contribution = await runtime.compose?.({
      chat,
      ui,
      settings,
      priorMessages: priorMessages as Message[],
      store,
    });
    if (!contribution) continue;
    if (contribution.tools?.length) moduleTools.push(...contribution.tools);
    if (contribution.stablePreambles?.length) stablePreambles.push(...contribution.stablePreambles);
    if (contribution.turnNotes?.length) turnNotes.push(...contribution.turnNotes);
    if (contribution.replacesBaseSystem) modulesReplaceBaseSystem = true;
    if (contribution.loop === 'agent') modulesRequestAgentLoop = true;
    if (contribution.messagePatch) {
      messagePatch = { ...(messagePatch ?? {}), ...contribution.messagePatch };
    }
  }
  const tools = [...searchTools, ...moduleTools];

  const baseSystem =
    !modulesReplaceBaseSystem && typeof settings.system === 'string' ? settings.system : undefined;
  const system = combineSystem(baseSystem, stablePreambles);
  const systemStable = stablePreambles.length > 0 ? system : undefined;

  const chatForMessages = {
    ...chat,
    settings: {
      ...chat.settings,
      modelId: settings.modelId,
      system: settings.system ?? chat.settings.system,
      generation: {
        ...chat.settings.generation,
        maxTokens: settings.generation.maxTokens ?? chat.settings.generation.maxTokens,
      },
    },
  };
  const newUserContent = newUser?.content;
  const userAttachments = preparedAttachments.length > 0 ? preparedAttachments : undefined;
  const modelList = Array.isArray(modelIndex?.all) ? modelIndex.all : [];
  const conversation = buildChatCompletionMessages({
    chat: chatForMessages,
    priorMessages,
    models: modelList,
    newUserContent,
    newUserAttachments: userAttachments,
    timestamps: settings.timestampsEnabled,
    inputs: settings.caps,
    ...(memoryTools.length > 0 ? { replayMemoryWrites: memory! } : {}),
  });
  const messages = withTurnNotes(conversation, turnNotes);
  const plugins = composePlugins({ messages, searchEnabled, searchProvider });

  return {
    system,
    systemStable,
    messages,
    tools: tools.length > 0 ? tools : undefined,
    plugins: Array.isArray(plugins) && plugins.length > 0 ? plugins : undefined,
    shouldPlan: toolSearch || memoryTools.length > 0,
    ...(modulesRequestAgentLoop ? { loop: 'agent' as const } : {}),
    settings,
    ...(messagePatch ? { messagePatch } : {}),
  };
}

/**
 * The conversation with the modules' notes for this turn at the head of the
 * latest user message, as a block of their own before the person's words. They
 * are never stored, so the next turn sends that message without them, and
 * everything before it stays word for word what the provider has already read.
 */
function withTurnNotes(messages: ModelMessage[], notes: string[]): ModelMessage[] {
  if (notes.length === 0) return messages;
  const note: ModelContentBlock = { type: 'text', text: notes.join('\n\n') };
  const at = messages.map((message) => message.role).lastIndexOf('user');
  if (at < 0) return [...messages, { role: 'user', content: [note] }];
  const latest = messages[at];
  const words: ModelContentBlock[] = Array.isArray(latest.content)
    ? latest.content
    : latest.content?.trim()
      ? [{ type: 'text', text: latest.content }]
      : [];
  const sent = messages.slice();
  sent[at] = { ...latest, content: [note, ...words] } as ModelMessage;
  return sent;
}
