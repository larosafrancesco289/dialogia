// Module: sidebar/chatRows
// Responsibility: What the sidebar's chat rows can do, and the one set of dialogs they
// share. A row asks; the sheet, the question or the menu belongs to the list.

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
  type SetStateAction,
} from 'react';
import {
  ArrowDownTrayIcon,
  FolderOpenIcon,
  PencilSquareIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { MoveChatSheet } from '@/components/MoveChatSheet';
import { MoveChatMenu } from '@/components/sidebar/MoveChatMenu';
import { BottomSheet, SheetItem } from '@/components/ui/BottomSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { t as translate, useT } from '@/lib/i18n';
import { buildSingleChatMarkdownExport, downloadBlob } from '@/lib/settings/chatMarkdown';
import { useChatStore } from '@/lib/store';
import type { Chat } from '@/lib/types';
import { MEDIA_QUERIES } from '@/lib/ui/breakpoints';
import { displayChatTitle } from '@/lib/ui/chatTitle';
import { canFocus, neighbourOf, refocusIfDropped } from '@/lib/ui/focus';

type Asked =
  | { about: 'actions' | 'delete'; chat: Chat }
  | { about: 'move'; chat: Chat; anchor?: DOMRect };

type ChatRows = {
  isMobile: boolean;
  editingId?: string;
  setEditingId: (chatId?: string) => void;
  /** A phone's long press: everything a hovering pointer finds on the row. */
  askForActions: (chat: Chat) => void;
  askToDelete: (chat: Chat) => void;
  /** On a phone a sheet; elsewhere a menu beside `anchor`. */
  askWhereTo: (chat: Chat, anchor?: DOMRect) => void;
  exportMarkdown: (chat: Chat) => void;
};

const ChatRowsContext = createContext<ChatRows | null>(null);

export function useChatRows(): ChatRows {
  const rows = useContext(ChatRowsContext);
  if (!rows) throw new Error('A chat row is shown outside its list');
  return rows;
}

const rowOf = (chatId: string) =>
  document.querySelector<HTMLElement>(`.chat-item[data-chat-id="${CSS.escape(chatId)}"]`);

async function exportMarkdown(chat: Chat) {
  const { models, setNotice } = useChatStore.getState();
  try {
    const exported = await buildSingleChatMarkdownExport(chat.id, models);
    if (exported) downloadBlob(exported.blob, exported.filename);
    else setNotice(translate('chatRow.exportEmpty'), 'info');
  } catch {
    setNotice(translate('data.exportFailed'));
  }
}

async function deleteChat(chat: Chat) {
  // The row goes with the chat and focus with it: hand it to the row that
  // takes its place, else to New chat. Picked now, while the row is here.
  const row = rowOf(chat.id);
  const rows = [
    ...(row?.closest('.sidebar-section')?.querySelectorAll<HTMLElement>('.chat-item') ?? []),
  ];
  const neighbour = row ? neighbourOf(rows, row) : undefined;
  await useChatStore.getState().deleteChat(chat.id);
  refocusIfDropped(
    () => neighbour,
    () => [...document.querySelectorAll('button[data-action="new-chat"]')].find(canFocus),
  );
}

async function moveChat(chat: Chat, folderId?: string) {
  if (folderId === chat.folderId) return;
  await useChatStore.getState().moveChatToFolder(chat.id, folderId);
  // Filed elsewhere, the row is drawn anew and the focus it had is dropped:
  // pick it up on the new row, if its folder is open.
  requestAnimationFrame(() => {
    if (document.activeElement === document.body) rowOf(chat.id)?.focus({ preventScroll: true });
  });
}

function ActionsSheet({
  chat,
  ask,
  onRename,
}: {
  chat?: Chat;
  ask: (next: SetStateAction<Asked | undefined>) => void;
  onRename: (chatId: string) => void;
}) {
  const t = useT();
  const title = chat ? displayChatTitle(chat.title) : '';
  return (
    <BottomSheet
      open={!!chat}
      label={t('chatRow.actionsFor', { title })}
      title={title}
      onClose={() => ask(undefined)}
    >
      {chat && (
        <>
          <SheetItem
            icon={<PencilSquareIcon />}
            onClick={() => {
              ask(undefined);
              onRename(chat.id);
            }}
          >
            {t('chatRow.rename')}
          </SheetItem>
          <SheetItem icon={<FolderOpenIcon />} onClick={() => ask({ about: 'move', chat })}>
            {t('chatRow.move')}
          </SheetItem>
          <SheetItem
            icon={<ArrowDownTrayIcon />}
            onClick={() => {
              ask(undefined);
              void exportMarkdown(chat);
            }}
          >
            {t('chatRow.export')}
          </SheetItem>
          <div className="sheet-rule" aria-hidden="true" />
          <SheetItem icon={<TrashIcon />} danger onClick={() => ask({ about: 'delete', chat })}>
            {t('common.delete')}
          </SheetItem>
        </>
      )}
    </BottomSheet>
  );
}

export function ChatRowsProvider({ children }: PropsWithChildren) {
  const t = useT();
  const isMobile = useMediaQuery(MEDIA_QUERIES.mobile);
  const folders = useChatStore((s) => s.folders);
  const [editingId, setEditingId] = useState<string>();
  const [asked, ask] = useState<Asked>();
  const rows = useMemo<ChatRows>(
    () => ({
      isMobile,
      editingId,
      setEditingId,
      askForActions: (chat) => ask({ about: 'actions', chat }),
      askToDelete: (chat) => ask({ about: 'delete', chat }),
      askWhereTo: (chat, anchor) => ask({ about: 'move', chat, anchor }),
      exportMarkdown: (chat) => void exportMarkdown(chat),
    }),
    [editingId, isMobile],
  );
  const chatAskedAbout = (about: Asked['about']) =>
    asked?.about === about ? asked.chat : undefined;
  const moving = chatAskedAbout('move');
  const deleting = chatAskedAbout('delete');
  const anchor = asked?.about === 'move' ? asked.anchor : undefined;

  const move = {
    folders,
    currentFolderId: moving?.folderId,
    onClose: () => ask(undefined),
    onMove: async (folderId?: string) => {
      ask(undefined);
      if (moving) await moveChat(moving, folderId);
    },
    onCreateAndMove: async (name: string) => {
      ask(undefined);
      if (!moving) return;
      const folder = await useChatStore.getState().createFolder(name);
      await moveChat(moving, folder.id);
    },
  };

  return (
    <ChatRowsContext.Provider value={rows}>
      {children}
      {isMobile && (
        <>
          <ActionsSheet chat={chatAskedAbout('actions')} ask={ask} onRename={setEditingId} />
          <MoveChatSheet
            open={!!moving}
            chatTitle={moving ? displayChatTitle(moving.title) : ''}
            {...move}
          />
        </>
      )}
      {!isMobile && moving && anchor && <MoveChatMenu anchor={anchor} {...move} />}
      <ConfirmDialog
        open={!!deleting}
        title={t('chatRow.deleteTitle')}
        description={t('chatRow.deleteBody', {
          title: deleting ? displayChatTitle(deleting.title) : '',
        })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => ask(undefined)}
        onConfirm={() => {
          ask(undefined);
          if (deleting) void deleteChat(deleting);
        }}
      />
    </ChatRowsContext.Provider>
  );
}
