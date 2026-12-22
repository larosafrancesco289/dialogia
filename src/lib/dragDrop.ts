// Module: dragDrop
// Responsibility: Filing chats by dragging them in the sidebar: onto a folder, out of
// one, or onto each other. One thing is dragged at a time, so it is held here.

import { t } from '@/lib/i18n';
import { useChatStore } from '@/lib/store';

let draggedId: string | undefined;

export const startDrag = (chatId: string) => {
  draggedId = chatId;
};

export const endDrag = () => {
  draggedId = undefined;
};

/** The chat being dragged, if any. */
export const draggedChatId = () => draggedId;

const takeDragged = () => {
  const chatId = draggedId;
  endDrag();
  return chatId;
};

/** Files the dragged chat in a folder, or, with none named, out of its own. */
export async function dropInFolder(folderId?: string): Promise<void> {
  const chatId = takeDragged();
  if (chatId) await useChatStore.getState().moveChatToFolder(chatId, folderId);
}

/**
 * A chat dropped on another chat: beside it if that one is in a folder,
 * otherwise into a new folder holding both. Resolves to the new folder's
 * id, so the caller can open it for naming.
 */
export async function dropOnChat(target: {
  id: string;
  folderId?: string;
}): Promise<string | undefined> {
  const chatId = takeDragged();
  if (!chatId || chatId === target.id) return undefined;
  const { createFolder, moveChatToFolder } = useChatStore.getState();
  if (target.folderId) {
    await moveChatToFolder(chatId, target.folderId);
    return undefined;
  }
  const folder = await createFolder(t('folder.newDefault'));
  await moveChatToFolder(target.id, folder.id);
  await moveChatToFolder(chatId, folder.id);
  return folder.id;
}
