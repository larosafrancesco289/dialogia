import { useEffect, useMemo, useRef, useState } from 'react';
import { FolderPlusIcon } from '@heroicons/react/24/outline';
import type { Folder } from '@/lib/types';
import { buildFolderOptions } from '@/components/MoveChatSheet';
import { AnchoredMenu } from '@/components/sidebar/AnchoredMenu';
import { InlineTitleEdit } from '@/components/sidebar/InlineTitleEdit';
import { useT } from '@/lib/i18n';

/**
 * Move a chat on desktop: a small menu beside the row. The folder it is in
 * carries the tick; New folder names one in place and files the chat there.
 */
export function MoveChatMenu({
  anchor,
  folders,
  currentFolderId,
  onMove,
  onCreateAndMove,
  onClose,
}: {
  anchor: HTMLElement;
  folders: Folder[];
  currentFolderId?: string;
  onMove: (folderId?: string) => void | Promise<void>;
  onCreateAndMove: (name: string) => void | Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const options = useMemo(() => buildFolderOptions(folders), [folders]);
  const newFolderRef = useRef<HTMLButtonElement | null>(null);
  const [naming, setNaming] = useState(false);
  const wasNamingRef = useRef(false);

  // Naming given up with Escape: back to the item that started it.
  useEffect(() => {
    const active = document.activeElement;
    if (wasNamingRef.current && !naming && (!active || active === document.body)) {
      newFolderRef.current?.focus();
    }
    wasNamingRef.current = naming;
  }, [naming]);

  return (
    <AnchoredMenu anchor={anchor} label={t('chatRow.move')} width={240} onClose={onClose}>
      <div className="menu-heading">{t('move.heading')}</div>
      <button
        type="button"
        role="menuitemradio"
        aria-checked={!currentFolderId}
        className="menu-item w-full text-left text-sm"
        onClick={() => void onMove(undefined)}
      >
        {t('move.noFolder')}
      </button>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="menuitemradio"
          aria-checked={option.id === currentFolderId}
          className="menu-item w-full text-left text-sm truncate"
          style={{ paddingLeft: `calc(10px + ${option.depth} * 1rem)` }}
          onClick={() => void onMove(option.id)}
        >
          {option.label}
        </button>
      ))}
      <div className="menu-rule" />
      {naming ? (
        <div className="menu-item">
          <InlineTitleEdit
            value=""
            placeholder={t('folder.namePlaceholder')}
            ariaLabel={t('folder.newName')}
            onCommit={(name) => onCreateAndMove(name)}
            onCancel={() => setNaming(false)}
          />
        </div>
      ) : (
        <button
          ref={newFolderRef}
          type="button"
          role="menuitem"
          className="menu-item w-full text-left text-sm flex items-center gap-2"
          onClick={() => setNaming(true)}
        >
          <FolderPlusIcon className="h-4 w-4 text-fg-muted" />
          {t('move.newFolder')}
        </button>
      )}
    </AnchoredMenu>
  );
}
