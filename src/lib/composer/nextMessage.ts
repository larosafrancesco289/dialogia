// Module: composer/nextMessage
// Responsibility: Changing what the next message is sent with. In a chat that is the chat's
// own settings; on the welcome page there is no chat yet, so it waits in the overrides the
// new chat starts from. The composer's buttons and its slash commands both change it here.

import type { UiNextOverrides } from '@/lib/contracts/ui';
import type { SearchMode } from '@/lib/search/providers/types';
import type { Chat, ChatSettingsPatch, ReasoningEffort } from '@/lib/types';

export type NextMessageChange = {
  modelId?: string;
  search?: { enabled?: boolean; provider?: SearchMode };
  effort?: ReasoningEffort;
};

export type NextMessageTarget = {
  /** The open chat, if any. */
  chat?: Chat;
  updateChatSettings: (patch: ChatSettingsPatch) => Promise<void>;
  setUI: (patch: { overrides: Partial<UiNextOverrides> }) => void;
};

export async function changeNextMessage(
  { chat, updateChatSettings, setUI }: NextMessageTarget,
  { modelId, search, effort }: NextMessageChange,
): Promise<void> {
  if (!chat) {
    setUI({
      overrides: {
        ...(modelId ? { modelId } : {}),
        ...(search ? { search } : {}),
        ...(effort
          ? { reasoning: { effort, ...(effort === 'none' ? { tokens: undefined } : {}) } }
          : {}),
      },
    });
    return;
  }
  await updateChatSettings({
    ...(modelId ? { modelId } : {}),
    ...(search ? { features: { search } } : {}),
    ...(effort
      ? {
          generation: {
            reasoningEffort: effort,
            ...(effort === 'none' ? { reasoningTokens: undefined } : {}),
          },
        }
      : {}),
  });
}
