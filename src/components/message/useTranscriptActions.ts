// Module: message/useTranscriptActions
// Responsibility: What a person can do to a message, and the state those acts leave on
// the list: which message is being edited, which one's sheet is up, and what is open
// over it. The actions read the store when called, so they never change identity and a
// message arriving re-renders no other.

import { useMemo, useRef, useState } from 'react';
import type { LightboxImage, TranscriptActions } from '@/components/message/transcript';
import { getMessage, getMessagesForChat } from '@/lib/messages/transcripts';
import { useChatStore } from '@/lib/store';
import { selectIsStreamingForChat, selectRepliesInOtherTab } from '@/lib/store/selectors';
import { focusComposer, isInComposer } from '@/lib/ui/focus';

/** The message before a reply that was typed, if any: a ledger line has no words to reword. */
function questionBefore(chatId: string, replyId: string): string | undefined {
  const messages = getMessagesForChat(useChatStore.getState(), chatId);
  const at = messages.findIndex((message) => message.id === replyId);
  const question = messages.slice(0, Math.max(at, 0)).findLast(({ role }) => role === 'user');
  return question?.ledger ? undefined : question?.id;
}

export function useTranscriptActions(chatId: string) {
  const [editingId, setEditingId] = useState<string>();
  // Up in the composer opened the editor, so leaving it goes back there.
  const fromComposer = useRef(false);
  const [sheetId, setSheetId] = useState<string>();
  const [versionToDelete, setVersionToDelete] = useState<string>();
  const [lightbox, setLightbox] = useState<{ images: LightboxImage[]; index: number }>();

  const actions = useMemo<TranscriptActions>(
    () => ({
      startEditing(messageId) {
        fromComposer.current = isInComposer();
        setEditingId(messageId);
      },
      stopEditing() {
        // While the editor is still there: focus that goes with it goes to the Edit button.
        if (fromComposer.current) focusComposer();
        setEditingId(undefined);
      },
      saveEdit(messageId, content) {
        if (!content.trim()) return;
        setEditingId(undefined);
        const store = useChatStore.getState();
        // Leading space can be meaning (an indented block); a trailing newline never is.
        const words = content.trimEnd();
        const saved =
          getMessage(store, chatId, messageId)?.role === 'assistant'
            ? store.editAssistantMessage(messageId, words)
            : store.editUserMessage(messageId, words, { rerun: true });
        saved.catch(() => undefined);
      },
      editQuestionBefore(replyId) {
        const questionId = questionBefore(chatId, replyId);
        if (questionId) setEditingId(questionId);
      },
      branch(messageId) {
        const store = useChatStore.getState();
        const busy =
          selectIsStreamingForChat(chatId)(store) ||
          selectRepliesInOtherTab(chatId)(store).length > 0;
        if (!busy) void store.branchChatFromMessage(messageId);
      },
      regenerate(replyId, modelId) {
        void useChatStore
          .getState()
          .regenerateAssistantMessage(replyId, modelId ? { modelId } : undefined);
      },
      askToDeleteVersion: setVersionToDelete,
      openImages: (images, index) => setLightbox({ images, index }),
      openSheet: setSheetId,
    }),
    [chatId],
  );

  return {
    actions,
    editingId,
    sheetId,
    closeSheet: () => setSheetId(undefined),
    versionToDelete,
    closeVersionToDelete: () => setVersionToDelete(undefined),
    lightbox,
    closeLightbox: () => setLightbox(undefined),
  };
}
