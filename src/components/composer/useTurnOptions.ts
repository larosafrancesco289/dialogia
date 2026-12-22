// Module: composer/useTurnOptions
// Responsibility: What the next message goes out with (model, search, thinking, memory), as
// the composer shows it and lets it be changed.

import { useMemo } from 'react';
import { shallow } from 'zustand/shallow';
import { changeNextMessage } from '@/lib/composer/nextMessage';
import { useDefaultModelId } from '@/lib/hooks/useModelCatalog';
import { useTutorModel } from '@/lib/hooks/useTutorModel';
import { chatAllowsMemory } from '@/lib/memory/notebook';
import {
  findModelById,
  getDefaultReasoningEffort,
  getSelectableReasoningEfforts,
  isAudioInputSupported,
  isReasoningSupported,
  isVisionSupported,
} from '@/lib/models';
import type { SearchMode } from '@/lib/search/providers/types';
import { DEFAULT_REASONING_EFFORT } from '@/lib/settings/generation';
import { useChatStore } from '@/lib/store';
import {
  selectCurrentChat,
  selectIsTutorEnabled,
  selectResolvedModelId,
  selectResolvedTurnSettings,
  selectSearchEnabled,
  selectSearchProvider,
} from '@/lib/store/selectors';
import { findModelEndpoint } from '@/lib/transport/endpointRegistry';
import type { ReasoningEffort } from '@/lib/types';

export type TurnOptions = ReturnType<typeof useTurnOptions>;

export function useTurnOptions() {
  const defaultModelId = useDefaultModelId();
  const state = useChatStore(
    (s) => ({
      chat: selectCurrentChat(s),
      models: s.models,
      chatModelId: selectResolvedModelId(defaultModelId)(s),
      tutorEnabled: selectIsTutorEnabled(s),
      searchEnabled: selectSearchEnabled(s),
      searchProvider: selectSearchProvider(s),
      chosenEffort: selectResolvedTurnSettings(s)?.generation.reasoningEffort,
      memoryEverywhere: s.ui.memoryEnabled !== false,
      // The endpoint registry lives outside React: subscribing to the endpoint list
      // re-reads it after the person changes a server's capabilities.
      endpoints: s.customEndpoints,
    }),
    shallow,
  );
  const { chat, models } = state;
  // A lesson's chat names the tutor's default until its first turn settles on a model that is
  // on offer; asking about that name would ask for a key the turn does not need.
  const tutorModelId = useTutorModel().id;
  const modelId = (state.tutorEnabled && tutorModelId) || state.chatModelId;
  const next = useChatStore((s) => s.ui.overrides?.reasoning);
  const model = useMemo(() => findModelById(models, modelId), [models, modelId]);
  const thinks = isReasoningSupported(model);
  const efforts = useMemo(() => getSelectableReasoningEfforts(model), [model]);
  const defaultEffort = thinks
    ? (getDefaultReasoningEffort(model) ?? DEFAULT_REASONING_EFFORT)
    : undefined;
  const memoryOn = chat && state.memoryEverywhere ? chatAllowsMemory(chat) : undefined;

  const change = (what: Parameters<typeof changeNextMessage>[1]) => {
    const store = useChatStore.getState();
    void changeNextMessage({ ...store, chat: selectCurrentChat(store) }, what);
  };

  return {
    models,
    modelId,
    defaultModelId,
    tutorEnabled: state.tutorEnabled,
    canSee: isVisionSupported(model),
    canHear: isAudioInputSupported(model),
    search: {
      enabled: state.searchEnabled,
      provider: state.searchProvider,
      /** Where the chosen model's requests go, which decides what search it can do. */
      endpoint: findModelEndpoint(modelId, model),
      toggle: () => {
        const on = chat ? chat.settings.features.search.enabled : state.searchEnabled;
        change({ search: { enabled: !on } });
      },
      select: (provider: SearchMode) => change({ search: { enabled: true, provider } }),
    },
    /** Absent when the model does not think, or the tutor decides how much it does. */
    thinking:
      thinks && !state.tutorEnabled
        ? {
            efforts,
            default: defaultEffort,
            current:
              state.chosenEffort ??
              (next?.effort as ReasoningEffort | undefined) ??
              (next?.tokens === undefined ? defaultEffort : undefined),
            select: (effort: ReasoningEffort) => change({ effort }),
          }
        : undefined,
    /** Absent before there is a chat, and while memory is off everywhere. */
    memory:
      memoryOn === undefined
        ? undefined
        : {
            on: memoryOn,
            toggle: () =>
              void useChatStore
                .getState()
                .updateChatSettings({ features: { memory: { enabled: !memoryOn } } }),
          },
  };
}
