import { useEffect, useId, useState } from 'react';
import { useChatStore } from '@/lib/store';
import { dropInFolder } from '@/lib/dragDrop';
import { onFolderRenameRequest, takeFolderRename } from '@/components/sidebar/pendingRename';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { useLongPressSheet } from '@/lib/hooks/useLongPressSheet';
import { MEDIA_QUERIES } from '@/lib/ui/breakpoints';
import { getFolderChildren, searchFolder, type FolderTreeIndex } from '@/lib/ui/sidebar/folderTree';
import { BottomSheet, SheetItem } from '@/components/ui/BottomSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ChatRow } from '@/components/sidebar/ChatRow';
import { useGrowingList } from '@/components/sidebar/useGrowingList';
import { FolderRowView } from '@/components/sidebar/FolderRowView';
import { PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline';
import type { Folder } from '@/lib/types';
import { useRevealOnOpen } from '@/lib/hooks/useRevealOnOpen';
import { useT } from '@/lib/i18n';

type FolderRowProps = {
  folder: Folder;
  folderTreeIndex: FolderTreeIndex;
  depth?: number;
  selectedChatId?: string;
  /** The sidebar search, lower-cased and trimmed; empty when not searching. */
  search?: string;
};

export function FolderRowContainer({
  folder,
  folderTreeIndex,
  depth = 0,
  selectedChatId,
  search = '',
}: FolderRowProps) {
  const t = useT();
  const { renameFolder, deleteFolder, toggleFolderExpanded } = useChatStore.getState();

  // A folder just made by dropping one chat on another opens for naming.
  const [isEditing, setIsEditing] = useState(() => takeFolderRename(folder.id));
  useEffect(
    () =>
      onFolderRenameRequest((id) => {
        if (id === folder.id && takeFolderRename(id)) setIsEditing(true);
      }),
    [folder.id],
  );
  const [isDragOver, setIsDragOver] = useState(false);
  const isMobile = useMediaQuery(MEDIA_QUERIES.mobile);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showActions, setShowActions] = useState(false);

  const held = getFolderChildren(folderTreeIndex, folder.id).chats.length;
  // While searching, a folder opens onto its matches and hides the rest.
  const inside = searchFolder(folderTreeIndex, search, folder);
  const isOpen = folder.isExpanded || !!search;
  const listId = useId();
  const revealClass = useRevealOnOpen(isOpen);
  const chats = useGrowingList(
    inside.chats,
    inside.chats.findIndex((chat) => chat.id === selectedChatId),
  );

  const handleToggleExpanded = () => void toggleFolderExpanded(folder.id);

  const longPress = useLongPressSheet({
    enabled: isMobile && !isEditing,
    onLongPress: () => setShowActions(true),
    onTap: () => {
      if (!isEditing) handleToggleExpanded();
    },
    delayMs: 500,
    moveThreshold: 8,
  });

  return (
    <div data-row-press>
      <FolderRowView
        folderId={folder.id}
        listId={listId}
        name={folder.name}
        count={held}
        depth={depth}
        isExpanded={isOpen}
        isEditing={isEditing}
        isDragOver={isDragOver}
        isMobile={isMobile}
        onToggleExpanded={handleToggleExpanded}
        onCommitEdit={async (name) => {
          setIsEditing(false);
          await renameFolder(folder.id, name);
        }}
        onCancelEdit={() => setIsEditing(false)}
        onStartEdit={() => setIsEditing(true)}
        onDelete={() => setShowDeleteConfirm(true)}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={async (event) => {
          event.preventDefault();
          event.stopPropagation();
          setIsDragOver(false);
          await dropInFolder(folder.id);
        }}
        onPointerDown={longPress.onPointerDown}
        onPointerMove={longPress.onPointerMove}
        onPointerUp={longPress.onPointerUp}
        onPointerCancel={longPress.onPointerCancel}
        onContextMenu={longPress.onContextMenu}
      />

      <BottomSheet
        open={isMobile && showActions}
        label={t('folder.actionsFor', { name: folder.name })}
        title={folder.name}
        onClose={() => setShowActions(false)}
        returnFocus={() =>
          document.querySelector<HTMLElement>(
            `.folder-row[data-folder-id="${CSS.escape(folder.id)}"] .folder-row__toggle`,
          )
        }
      >
        <SheetItem
          icon={<PencilSquareIcon />}
          onClick={() => {
            setShowActions(false);
            setIsEditing(true);
          }}
        >
          {t('folder.rename')}
        </SheetItem>
        <div className="sheet-rule" aria-hidden="true" />
        <SheetItem
          icon={<TrashIcon />}
          danger
          onClick={() => {
            setShowActions(false);
            setShowDeleteConfirm(true);
          }}
        >
          {t('folder.delete')}
        </SheetItem>
      </BottomSheet>

      <ConfirmDialog
        open={showDeleteConfirm}
        title={t('folder.deleteTitle')}
        description={
          held > 0
            ? t('folder.deleteBodyChats', { name: folder.name })
            : t('folder.deleteBodyEmpty', { name: folder.name })
        }
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={async () => {
          setShowDeleteConfirm(false);
          await deleteFolder(folder.id);
        }}
      />

      {isOpen && (
        // Eases open like the reasoning line, instead of snapping.
        <div id={listId} className={revealClass}>
          <div>
            {inside.folders.map((subFolder) => (
              <FolderRowContainer
                key={subFolder.id}
                folder={subFolder}
                folderTreeIndex={folderTreeIndex}
                depth={depth + 1}
                selectedChatId={selectedChatId}
                search={inside.search}
              />
            ))}
            {chats.shown.map((chat) => (
              <ChatRow
                key={chat.id}
                chat={chat}
                depth={depth + 1}
                isSelected={selectedChatId === chat.id}
              />
            ))}
            {chats.hasMore && <div ref={chats.endRef} className="h-px" />}
          </div>
        </div>
      )}
    </div>
  );
}
