// Module: sidebar/chatRows
// Responsibility: What the sidebar's chat rows can do, and the one set of dialogs they
// share. A row asks; the sheet, the question or the menu belongs to the list.

import { createContext, useContext, useMemo, useState, type PropsWithChildren } from 'react';
import {
  ArrowDownTrayIcon,
  FolderArrowDownIcon,
  PencilSquareIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { MoveChatSheet } from '@/components/MoveChatSheet';
import { AnchoredMenu, MenuAction } from '@/components/sidebar/AnchoredMenu';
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

/** `anchor` is the row's button, which a desktop's menus stand beside. A phone has sheets. */
type Asked = { about: 'actions' | 'move' | 'delete'; chat: Chat; anchor?: HTMLElement };

type ChatRows = {
  isMobile: boolean;
  editingId?: string;
  setEditingId: (chatId?: string) => void;
  /** The chat whose menu is open. */
  menuFor?: string;
  /** Everything a row can do: a sheet on a phone, elsewhere a menu beside `anchor`. Asked
      again from the same row, it closes. */
  askForActions: (chat: Chat, anchor?: HTMLElement) => void;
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

type ActionsProps = {
  asked: Asked;
  ask: (next?: Asked) => void;
  onRename: (chatId: string) => void;
};

/** What can be done with a chat, the same on a phone's sheet and in a desktop's menu. */
function useChatActions({ asked, ask, onRename }: ActionsProps) {
  const t = useT();
  const { chat } = asked;
  const rename = () => {
    ask(undefined);
    onRename(chat.id);
  };
  const download = () => {
    ask(undefined);
    void exportMarkdown(chat);
  };
  return {
    ordinary: [
      { label: t('chatRow.rename'), icon: <PencilSquareIcon />, act: rename },
      {
        label: t('chatRow.move'),
        icon: <FolderArrowDownIcon />,
        act: () => ask({ ...asked, about: 'move' }),
      },
      { label: t('chatRow.export'), icon: <ArrowDownTrayIcon />, act: download },
    ],
    remove: {
      label: t('common.delete'),
      icon: <TrashIcon />,
      act: () => ask({ ...asked, about: 'delete' }),
    },
  };
}

function SheetActions(props: ActionsProps) {
  const { ordinary, remove } = useChatActions(props);
  return (
    <>
      {ordinary.map(({ label, icon, act }) => (
        <SheetItem key={label} icon={icon} onClick={act}>
          {label}
        </SheetItem>
      ))}
      <div className="sheet-rule" aria-hidden="true" />
      <SheetItem icon={remove.icon} danger onClick={remove.act}>
        {remove.label}
      </SheetItem>
    </>
  );
}

function ActionsMenu(props: ActionsProps & { anchor: HTMLElement }) {
  const t = useT();
  const { ordinary, remove } = useChatActions(props);
  const title = displayChatTitle(props.asked.chat.title);
  return (
    <AnchoredMenu
      anchor={props.anchor}
      label={t('chatRow.actionsFor', { title })}
      width={216}
      onClose={() => props.ask(undefined)}
    >
      {ordinary.map(({ label, icon, act }) => (
        <MenuAction key={label} icon={icon} onClick={act}>
          {label}
        </MenuAction>
      ))}
      <div className="menu-rule" />
      <MenuAction icon={remove.icon} danger onClick={remove.act}>
        {remove.label}
      </MenuAction>
    </AnchoredMenu>
  );
}

export function ChatRowsProvider({ children }: PropsWithChildren) {
  const t = useT();
  const isMobile = useMediaQuery(MEDIA_QUERIES.mobile);
  const folders = useChatStore((s) => s.folders);
  const [editingId, setEditingId] = useState<string>();
  const [asked, ask] = useState<Asked>();
  const menuFor = asked?.about === 'actions' ? asked.chat.id : undefined;
  const rows = useMemo<ChatRows>(
    () => ({
      isMobile,
      editingId,
      setEditingId,
      menuFor,
      askForActions: (chat, anchor) =>
        ask((open) =>
          open?.about === 'actions' && open.chat.id === chat.id
            ? undefined
            : { about: 'actions', chat, anchor },
        ),
    }),
    [editingId, isMobile, menuFor],
  );
  const chatAskedAbout = (about: Asked['about']) =>
    asked?.about === about ? asked.chat : undefined;
  const moving = chatAskedAbout('move');
  const deleting = chatAskedAbout('delete');
  const acting = asked?.about === 'actions' ? asked : undefined;
  const actingOn = acting ? displayChatTitle(acting.chat.title) : '';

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
          <BottomSheet
            open={!!acting}
            label={t('chatRow.actionsFor', { title: actingOn })}
            title={actingOn}
            onClose={() => ask(undefined)}
          >
            {acting && <SheetActions asked={acting} ask={ask} onRename={setEditingId} />}
          </BottomSheet>
          <MoveChatSheet
            open={!!moving}
            chatTitle={moving ? displayChatTitle(moving.title) : ''}
            {...move}
          />
        </>
      )}
      {!isMobile && acting?.anchor && (
        <ActionsMenu asked={acting} anchor={acting.anchor} ask={ask} onRename={setEditingId} />
      )}
      {!isMobile && moving && asked?.anchor && <MoveChatMenu anchor={asked.anchor} {...move} />}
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
