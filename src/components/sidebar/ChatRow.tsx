import { memo, useId, useRef, useState, type DragEvent, type ReactElement } from 'react';
import {
  AcademicCapIcon,
  ArrowDownTrayIcon,
  FolderArrowDownIcon,
  PencilSquareIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { useChatRows } from '@/components/sidebar/chatRows';
import { InlineTitleEdit } from '@/components/sidebar/InlineTitleEdit';
import { requestFolderRename } from '@/components/sidebar/pendingRename';
import { IconButton } from '@/components/ui/IconButton';
import { draggedChatId, dropOnChat, endDrag, startDrag } from '@/lib/dragDrop';
import { useLongPressSheet } from '@/lib/hooks/useLongPressSheet';
import { useT } from '@/lib/i18n';
import { useChatStore } from '@/lib/store';
import type { Chat } from '@/lib/types';
import { displayChatTitle, splitBranchTitle } from '@/lib/ui/chatTitle';
import { cn } from '@/lib/ui/cn';

/** Rows inside a folder start where the folder's name starts. */
export const ROW_INDENT = 24;

type ChatRowProps = {
  chat: Chat;
  depth?: number;
  collapsed?: boolean;
  isSelected: boolean;
};

function RowAction({
  title,
  label,
  icon,
  onClick,
}: {
  title: string;
  label: string;
  icon: ReactElement;
  onClick: (button: HTMLElement) => void;
}) {
  return (
    <IconButton
      size="sm"
      title={title}
      ariaLabel={label}
      onClick={(event) => {
        event?.stopPropagation();
        if (event) onClick(event.currentTarget as HTMLElement);
      }}
    >
      {icon}
    </IconButton>
  );
}

/** What a hovering pointer, or the keyboard, finds at the end of a row. */
function RowActions({ chat, title }: { chat: Chat; title: string }) {
  const t = useT();
  const rows = useChatRows();
  return (
    <div className="chat-item__actions">
      <RowAction
        title={t('chatRow.rename')}
        label={t('chatRow.renameNamed', { title })}
        icon={<PencilSquareIcon />}
        onClick={() => rows.setEditingId(chat.id)}
      />
      <RowAction
        title={t('chatRow.move')}
        label={t('chatRow.moveNamed', { title })}
        icon={<FolderArrowDownIcon />}
        onClick={(button) => rows.askWhereTo(chat, button.getBoundingClientRect())}
      />
      <RowAction
        title={t('chatRow.export')}
        label={t('chatRow.exportNamed', { title })}
        icon={<ArrowDownTrayIcon />}
        onClick={() => rows.exportMarkdown(chat)}
      />
      <RowAction
        title={t('common.delete')}
        label={t('chatRow.deleteNamed', { title })}
        icon={<TrashIcon />}
        onClick={() => rows.askToDelete(chat)}
      />
    </div>
  );
}

function RowTitle({ id, title, isTutor }: { id: string; title: string; isTutor: boolean }) {
  const t = useT();
  // The title it was drawn with. A later one (the generated title arriving,
  // a rename) fades in; the list's first paint does not.
  const firstTitle = useRef(title);
  // A branch shares its chat's title: the marker that tells them apart is kept
  // out of the truncation, which would otherwise cut it first.
  const { name, branch } = splitBranchTitle(title);
  return (
    <>
      {isTutor && <AcademicCapIcon className="chat-item__kind" aria-hidden="true" />}
      <div
        key={title}
        id={id}
        className={cn(
          'flex flex-1 min-w-0 text-sm',
          title !== firstTitle.current && 'chat-item__title--new',
        )}
      >
        {isTutor && <span className="sr-only">{t('chatRow.tutoring')} </span>}
        <span className="truncate">{name}</span>
        {branch && <span className="chat-item__branch">{t('chat.branchMark')}</span>}
      </div>
    </>
  );
}

/** Another chat dropped on this one: filed beside it, or together with it in a new folder. */
function useDropTarget(chat: Chat) {
  const [isDragOver, setIsDragOver] = useState(false);
  // The row itself, or a file from outside, falls through to the list.
  const takes = (event: DragEvent) => {
    const dragged = draggedChatId();
    if (!dragged || dragged === chat.id) return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  };
  return {
    isDragOver,
    onDragOver: (event: DragEvent) => {
      if (!takes(event)) return;
      event.dataTransfer.dropEffect = 'move';
      setIsDragOver(true);
    },
    onDragLeave: () => setIsDragOver(false),
    onDrop: async (event: DragEvent) => {
      if (!takes(event)) return;
      setIsDragOver(false);
      const folderId = await dropOnChat(chat);
      if (folderId) requestFolderRename(folderId);
    },
  };
}

export const ChatRow = memo(function ChatRow({
  chat,
  depth = 0,
  collapsed = false,
  isSelected,
}: ChatRowProps) {
  const t = useT();
  const { isMobile, editingId, setEditingId, askForActions } = useChatRows();
  const { isDragOver, ...dropTarget } = useDropTarget(chat);
  const titleId = useId();
  const isEditing = editingId === chat.id;
  const title = displayChatTitle(chat.title);
  const open = () => useChatStore.getState().selectChat(chat.id);
  const stopEditing = () => setEditingId(undefined);
  const longPress = useLongPressSheet({
    enabled: isMobile && !isEditing,
    onLongPress: () => askForActions(chat),
    onTap: open,
  });
  const withPointer = !isMobile && !isEditing;

  return (
    <div
      className={cn(
        'flex items-center gap-2 px-4 py-2 cursor-pointer group chat-item',
        isSelected && 'selected',
        isEditing && 'is-editing',
        isDragOver && 'is-drag-over',
      )}
      data-chat-id={chat.id}
      // The row truncates a long title; hovering reads it whole.
      title={isEditing ? undefined : title}
      style={depth ? { marginLeft: `${depth * ROW_INDENT}px` } : undefined}
      // Reachable by keyboard: Enter or Space opens the chat, F2 renames it.
      // A link to the chat, named by its title alone: the row's own buttons
      // are read on their own, not as part of its name.
      tabIndex={isEditing ? -1 : 0}
      role={isEditing ? undefined : 'link'}
      aria-labelledby={!isEditing && !collapsed ? titleId : undefined}
      aria-label={!isEditing && collapsed ? title : undefined}
      aria-current={isSelected ? 'page' : undefined}
      onClick={withPointer ? open : undefined}
      onDoubleClick={withPointer ? () => setEditingId(chat.id) : undefined}
      onKeyDown={(event) => {
        if (isEditing || event.target !== event.currentTarget) return;
        const opens = event.key === 'Enter' || event.key === ' ';
        if (!opens && event.key !== 'F2') return;
        event.preventDefault();
        if (opens) open();
        else setEditingId(chat.id);
      }}
      draggable={withPointer}
      onDragStart={() => startDrag(chat.id)}
      onDragEnd={endDrag}
      {...dropTarget}
      {...longPress}
    >
      {isEditing ? (
        <InlineTitleEdit
          value={chat.title}
          ariaLabel={t('chatRow.name')}
          onCommit={(next) => {
            stopEditing();
            void useChatStore.getState().renameChat(chat.id, next);
          }}
          onCancel={stopEditing}
        />
      ) : (
        !collapsed && (
          <>
            <RowTitle
              id={titleId}
              title={chat.title}
              isTutor={!!chat.settings?.features?.tutor?.enabled}
            />
            <RowActions chat={chat} title={title} />
          </>
        )
      )}
    </div>
  );
});
