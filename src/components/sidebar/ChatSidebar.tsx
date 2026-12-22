import { useMemo, useRef, useState } from 'react';
import {
  ChevronRightIcon,
  DocumentPlusIcon,
  FolderPlusIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import { shallow } from 'zustand/shallow';
import { ChatRow } from '@/components/sidebar/ChatRow';
import { ChatRowsProvider } from '@/components/sidebar/chatRows';
import { FolderRowContainer } from '@/components/sidebar/FolderRowContainer';
import { groupByRecency } from '@/components/sidebar/groupByRecency';
import { InlineTitleEdit } from '@/components/sidebar/InlineTitleEdit';
import { SidebarSearch } from '@/components/sidebar/SidebarSearch';
import { useGrowingList } from '@/components/sidebar/useGrowingList';
import { IconButton } from '@/components/ui/IconButton';
import { LogoMark } from '@/components/ui/LogoMark';
import { dropInFolder } from '@/lib/dragDrop';
import { useT } from '@/lib/i18n';
import { useChatStore } from '@/lib/store';
import { refocusIfDropped } from '@/lib/ui/focus';
import { buildFolderTreeIndex, searchFolder } from '@/lib/ui/sidebar/folderTree';

/** The brand, and the two things a list can be given: a chat and a folder. */
function SidebarHeader({
  collapsed,
  onNewFolder,
}: {
  collapsed: boolean;
  onNewFolder: () => void;
}) {
  const t = useT();
  const newChat = useChatStore((s) => s.newChat);
  return (
    <div className="app-header justify-between">
      <div className="brand">
        <LogoMark className="brand__mark" />
        {!collapsed && <span className="brand__name">Dialogia</span>}
      </div>
      <div className="flex items-center gap-2">
        <IconButton
          onClick={() => void newChat()}
          title={t('sidebar.newChat')}
          action="new-chat"
          className="w-11 h-11 sm:w-9 sm:h-9"
        >
          <DocumentPlusIcon className="h-5 w-5" />
        </IconButton>
        {!collapsed && (
          <IconButton
            onClick={onNewFolder}
            title={t('sidebar.createFolder')}
            className="w-11 h-11 sm:w-9 sm:h-9"
          >
            <FolderPlusIcon className="h-5 w-5" />
          </IconButton>
        )}
      </div>
    </div>
  );
}

/**
 * Naming a new folder in the list. The field's row goes once the name is settled, and
 * focus with it: it is handed to the new folder, else back to what opened the field.
 */
function useNewFolder() {
  const [naming, setNaming] = useState(false);
  const opener = useRef<Element | null>(null);
  const settle = (folderId?: string) =>
    refocusIfDropped(
      () =>
        folderId
          ? document.querySelector(`.folder-row[data-folder-id="${CSS.escape(folderId)}"]`)
          : null,
      () => opener.current,
    );
  return {
    naming,
    start: () => {
      opener.current = document.activeElement;
      setNaming(true);
    },
    cancel: () => {
      setNaming(false);
      settle();
    },
    create: async (name: string) => {
      setNaming(false);
      const folder = await useChatStore.getState().createFolder(name);
      settle(folder.id);
    },
  };
}

function NewFolderRow({
  onCommit,
  onCancel,
}: {
  onCommit: (name: string) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  return (
    // tabIndex -1, as an editing row has: Enter or Escape leaves focus
    // here, not on whatever holds the list, until the row is gone.
    <div
      className="chat-item folder-row is-editing flex items-center gap-2 px-4 py-2"
      tabIndex={-1}
    >
      <ChevronRightIcon className="folder-row__chevron" aria-hidden="true" />
      <InlineTitleEdit
        value=""
        placeholder={t('folder.namePlaceholder')}
        ariaLabel={t('folder.newName')}
        onCommit={onCommit}
        onCancel={onCancel}
      />
    </div>
  );
}

export function ChatSidebar({
  embedded = false,
}: {
  /** Inside a sheet that brings its own title and close button. */
  embedded?: boolean;
}) {
  const t = useT();
  const { chats, folders, selectedChatId, foldedAway } = useChatStore(
    (s) => ({
      chats: s.chats,
      folders: s.folders,
      selectedChatId: s.selectedChatId,
      foldedAway: s.ui.sidebarCollapsed ?? false,
    }),
    shallow,
  );
  const collapsed = !embedded && foldedAway;
  const newFolder = useNewFolder();
  const [query, setQuery] = useState('');
  const search = query.trim().toLowerCase();
  const tree = useMemo(() => buildFolderTreeIndex(folders, chats), [folders, chats]);
  const found = useMemo(() => searchFolder(tree, search), [tree, search]);
  const loose = useGrowingList(
    found.chats,
    found.chats.findIndex((chat) => chat.id === selectedChatId),
  );
  // The list is searched by title. What was said in the chats is a longer look, which
  // quick search does; it goes on from the same words.
  const searchMessages = () =>
    useChatStore.getState().setUI({ quickSearchOpen: true, quickSearchQuery: query.trim() });
  const nothingFound = !!search && !found.folders.length && !found.chats.length;
  const namingFolder = newFolder.naming && !collapsed;

  return (
    <ChatRowsProvider>
      <div className="h-full flex flex-col w-full">
        {!embedded && <SidebarHeader collapsed={collapsed} onNewFolder={newFolder.start} />}
        <SidebarSearch
          value={query}
          onChange={setQuery}
          onSubmit={searchMessages}
          collapsed={collapsed}
          action={
            embedded ? (
              <IconButton onClick={newFolder.start} title={t('sidebar.createFolder')}>
                <FolderPlusIcon className="h-5 w-5" />
              </IconButton>
            ) : undefined
          }
        />

        <div
          className="scroll-area flex-1 sidebar-section"
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(event) => {
            event.preventDefault();
            void dropInFolder();
          }}
        >
          {(found.folders.length > 0 || namingFolder) && (
            <section className="sidebar-group" aria-label={t('sidebar.folders')}>
              {!collapsed && <h3 className="sidebar-group__label">{t('sidebar.folders')}</h3>}
              {namingFolder && (
                <NewFolderRow onCommit={newFolder.create} onCancel={newFolder.cancel} />
              )}
              {found.folders.map((folder) => (
                <FolderRowContainer
                  key={folder.id}
                  folder={folder}
                  folderTreeIndex={tree}
                  selectedChatId={selectedChatId}
                  search={search}
                />
              ))}
            </section>
          )}

          {groupByRecency(loose.shown).map((group) => (
            <section key={group.label} className="sidebar-group" aria-label={group.label}>
              {!collapsed && <h3 className="sidebar-group__label">{group.label}</h3>}
              {group.chats.map((chat) => (
                <ChatRow
                  key={chat.id}
                  chat={chat}
                  collapsed={collapsed}
                  isSelected={selectedChatId === chat.id}
                />
              ))}
            </section>
          ))}
          {loose.hasMore && <div ref={loose.endRef} className="h-px" />}

          {!collapsed && nothingFound && (
            <p className="sidebar-empty">{t('sidebar.noMatch', { query: query.trim() })}</p>
          )}
          {!collapsed && search && (
            <button type="button" className="sidebar-further" onClick={searchMessages}>
              <MagnifyingGlassIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t('sidebar.searchMessages', { query: query.trim() })}
              </span>
            </button>
          )}
        </div>
      </div>
    </ChatRowsProvider>
  );
}
