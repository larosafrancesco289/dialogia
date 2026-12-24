// Module: services/turns
// Responsibility: Orchestrate chat turn lifecycle (send, regenerate, tutor persistence)
// while keeping the Zustand message slice focused on state updates.

import type { DraftAttachment, Chat, Message } from '@/lib/types';
import type { StoreGetter, StoreSetter, TurnContext } from '@/lib/agent/types';
import type { Repository } from '@/lib/db/repository';
import type { StoreGetter as StoreStateGetter } from '@/lib/store/stateTypes';
import { applyModuleSettingsDefaults } from '@/lib/settings/moduleDefaults';
import { regenerate } from '@/lib/agent/regenerate';
import { isUntitledChat } from '@/lib/services/chatService';
import { guardZdrOrNotify, isZdrAllowedCached } from '@/lib/policy/zdr/cache';
import { clearTurnController, setTurnController } from '@/lib/turns/runtime';
import { prepareSendRuntime } from '@/lib/turns/runtime';
import { spawnTurnMessages } from '@/lib/services/turns/spawn';
import { executeModelTurn } from '@/lib/services/turns/executor';
import { handleTurnApiError } from '@/lib/services/turns/errors';
import { resolveSingleModelAuth } from '@/lib/services/auth';
import { enforceZdrGate, isTutorRuntimeEnabled } from '@/lib/policy/runtime';
import { resolveTutorModelId } from '@/lib/models';
import { createAssistantMessage } from '@/lib/messages/createMessage';
import { resetEphemeralUi } from '@/lib/ui/defaults';
import { triggerAsyncTitleGeneration } from '@/lib/services/titleGenerator';
import { appendMessagesToChat, getMessagesForChat } from '@/lib/messages/transcripts';
import {
  canRedoReply,
  latestExchangeOnly,
  notifyReplyRestored,
  notifyReplyRetracted,
} from '@/lib/modules';

export type SendTurnOptions = {
  content: string;
  attachments?: DraftAttachment[];
  metadata?: Message['metadata'];
  /** The message records an interface action; see `Message.ledger`. */
  ledger?: boolean;
  /** Called once the turn's messages exist and the chat reads as streaming. */
  onStarted?: () => void;
  /**
   * Asked again just before the turn claims the chat. Loading the chat, the turn
   * code and the ZDR check can take long enough for another tab to start a reply there.
   */
  mayStart?: () => boolean;
  set: StoreSetter;
  get: StoreGetter;
  repository: Repository;
};

export type AppendAssistantArgs = {
  content: string;
  modelId?: string;
  set: StoreSetter;
  get: StoreGetter;
  repository: Repository;
};

export async function appendAssistantTurn({
  content,
  modelId,
  set,
  get,
  repository,
}: AppendAssistantArgs) {
  const chatId = get().selectedChatId;
  if (!chatId) return;
  const chat = get().chats.find((c) => c.id === chatId);
  if (!chat) return;
  const now = Date.now();
  const assistantMsg = createAssistantMessage({
    chatId,
    content,
    createdAt: now,
    model: modelId || chat.settings.modelId,
  });
  set((state) => appendMessagesToChat(state, chatId, [assistantMsg]));
  const persistMessage = repository.saveMessage;
  await persistMessage(assistantMsg);
}

export async function sendUserTurn({
  content,
  attachments,
  metadata,
  ledger,
  onStarted,
  mayStart,
  set,
  get,
  repository,
}: SendTurnOptions) {
  const runtime = await prepareSendRuntime({ attachments, set, get, repository });
  if (!runtime) return;
  let currentChat = runtime.chat;
  const { chatId, ui, tutorEnabled, activeModelIds, primaryModelId, modelContexts } = runtime;
  let { priorMessages } = runtime;
  if (!activeModelIds.length || !primaryModelId) return;

  const zdrAllowed = await enforceZdrGate(ui, modelContexts.keys(), (modelId) =>
    guardZdrOrNotify(modelId, set, get),
  );
  if (!zdrAllowed) return;
  if (mayStart && !mayStart()) return;

  if (ui.overrides) {
    set((state) => ({ ui: resetEphemeralUi(state.ui) }));
  }

  // A tutor chat's greeting is written by its first send, ahead of the learner's
  // message, and read into this request's history so the model sees what they saw.
  if (tutorEnabled && !priorMessages.some((m) => m.tutorWelcome)) {
    await get()
      .prepareTutorWelcomeMessage?.(chatId)
      .catch(() => undefined);
    priorMessages = getMessagesForChat(get(), chatId);
  }

  const spawned = await spawnTurnMessages({
    chatId,
    content,
    metadata,
    ledger,
    primaryAttachments: modelContexts.get(primaryModelId)?.attachments ?? [],
    activeModelIds,
    set,
    get,
    repository,
  });
  onStarted?.();
  if (!spawned) return;

  const { assistantByModel, masterController, markComplete, completeAll } = spawned;
  const primaryAssistant = assistantByModel.get(primaryModelId);
  if (!primaryAssistant) {
    completeAll();
    return;
  }

  const primaryContext = modelContexts.get(primaryModelId);
  if (!primaryContext) {
    completeAll();
    return;
  }

  if (isUntitledChat(currentChat.title)) {
    triggerAsyncTitleGeneration(
      currentChat.id,
      content,
      // The person may have named the chat while the title was in flight.
      async (id, title) => {
        const chat = get().chats.find((c) => c.id === id);
        if (chat && isUntitledChat(chat.title)) await get().renameChat(id, title);
      },
      primaryContext.auth.endpoint,
      get().ui.zdrOnly === true,
      primaryModelId,
      get().models,
      // The title model is usually a cheaper one the gate above never saw.
      // Without it the chat keeps its first-message title, and no notice.
      (modelId) => enforceZdrGate(get().ui, [modelId], async (id) => isZdrAllowedCached(id, get)),
    );
  }

  const runPerModel = (modelId: string) =>
    executeModelTurn({
      modelId,
      isPrimary: modelId === primaryModelId,
      assistantMessage: assistantByModel.get(modelId),
      attachments: modelContexts.get(modelId)?.attachments ?? [],
      runtime,
      content,
      priorMessages,
      masterController,
      markComplete,
      set,
      get,
      getCurrentChat: () => currentChat,
      updateChat: (nextChat) => {
        currentChat = nextChat;
      },
      repository,
    });

  await Promise.allSettled(activeModelIds.map(runPerModel));
}

export type RegenerateTurnArgs = {
  messageId: string;
  overrideModelId?: string;
  /** As for a send, and asked before the old reply is retracted. */
  mayStart?: () => boolean;
  /** Replace the reply and its versions rather than add a version. */
  replace?: boolean;
  set: StoreSetter;
  get: StoreGetter;
  repository: Repository;
};

export async function regenerateTurn({
  messageId,
  overrideModelId,
  mayStart,
  replace,
  set,
  get,
  repository,
}: RegenerateTurnArgs) {
  const chatId = get().selectedChatId;
  if (!chatId) return;
  const initialChat = get().chats.find((c) => c.id === chatId);
  if (!initialChat) return;
  let chat: Chat = initialChat;

  const uiState = get().ui;
  const tutorEnabled = isTutorRuntimeEnabled(uiState, chat);
  // Turn code sees a core-typed getter; the store behind it is the composed one.
  const getState = get as unknown as StoreStateGetter;
  if (!canRedoReply(getState(), chatId, messageId)) return;

  if (tutorEnabled) {
    const ensured = applyModuleSettingsDefaults({ chat, ui: uiState });
    overrideModelId = resolveTutorModelId(
      ensured.preferredModelId ||
        uiState.tutor?.defaultModelId ||
        chat.settings.features.tutor?.defaultModelId ||
        overrideModelId,
      get().modelIndex.all,
    );
    if (ensured.changed) {
      const updatedChat: Chat = {
        ...chat,
        settings: ensured.nextSettings,
        updatedAt: Date.now(),
      };
      set((state) => ({ chats: state.chats.map((c) => (c.id === chatId ? updatedChat : c)) }));
      chat = updatedChat;
      try {
        await repository.saveChat(updatedChat);
      } catch {
        /* ignore */
      }
    }
  }

  const targetModel = overrideModelId || chat.settings.modelId;
  const modelIndexSnapshot = get().modelIndex;
  const targetAuth = resolveSingleModelAuth({
    modelId: targetModel,
    modelIndex: modelIndexSnapshot,
    set,
    get,
  });
  if (!targetAuth) return;
  const canUseModel = await enforceZdrGate(get().ui, [targetModel], (modelId) =>
    guardZdrOrNotify(modelId, set, get),
  );
  if (!canUseModel) return;

  if (!getMessagesForChat(get(), chatId).some((m) => m.id === messageId)) return;
  if (mayStart && !mayStart()) return;
  // The old reply's cards and what its turn recorded go before the new one is composed.
  await notifyReplyRetracted({ get: getState }, { chatId, messageId });
  // A module whose record follows the transcript has just let go of the old
  // reply's, so an older version could not be shown again as it was.
  const keepVersions = !replace && !latestExchangeOnly(getState(), chatId);
  const messages = getMessagesForChat(get(), chatId);

  const controller = new AbortController();
  try {
    setTurnController(chatId, controller);
    const turnContext = {
      auth: targetAuth,
      set,
      get,
      models: get().models,
      modelIndex: modelIndexSnapshot,
      persistMessage: repository.saveMessage,
    } satisfies TurnContext;
    await regenerate({
      chat,
      chatId,
      targetMessageId: messageId,
      messages,
      turn: turnContext,
      controller,
      overrideModelId,
      keepVersions,
      onOriginalRestored: () => notifyReplyRestored({ get: getState }, { chatId, messageId }),
    });
  } catch (error: unknown) {
    handleTurnApiError(error, get, targetAuth, { chatId, messageId });
    clearTurnController(chatId, controller);
  }
}
