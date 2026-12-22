import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';
import { useChatStore } from '@/lib/store';
import { shortDate } from '@/lib/ui/shortDate';
import { MEDIA_QUERIES } from '@/lib/ui/breakpoints';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import type { MemoryFolder, MemoryNote } from '@/lib/types';
import { useT } from '@/lib/i18n';
import { displayChatTitle } from '@/lib/ui/chatTitle';
import { folderDescription, folderName } from '@/lib/ui/memoryFolder';
import { isComposing } from '@/lib/ui/composing';

/** Opens a chat from the Memory page, which steps aside for it. */
export function useOpenChat() {
  const selectChat = useChatStore((s) => s.selectChat);
  const setUI = useChatStore((s) => s.setUI);
  return (chatId: string) => {
    selectChat(chatId);
    setUI({ memoryOpen: false, memoryFolderId: undefined, mobile: { drawerOpen: false } });
  };
}

/** How an open note is kept or let go. A phone's keyboard has no Escape;
 * its Done (or a tap elsewhere) keeps the note. */
function EditHint() {
  const t = useT();
  const touch = useMediaQuery(MEDIA_QUERIES.touch);
  return (
    <span className="memory-note__meta">
      {t(touch ? 'memory.editHintTouch' : 'memory.editHint')}
    </span>
  );
}

function Provenance({ note }: { note: MemoryNote }) {
  const t = useT();
  const source = useChatStore((s) =>
    note.sourceChatId ? s.chats.find((chat) => chat.id === note.sourceChatId) : undefined,
  );
  const openChat = useOpenChat();
  const who = t(
    note.author === 'model'
      ? 'memory.byModel'
      : note.updatedAt > note.createdAt
        ? 'memory.editedByYou'
        : 'memory.byYou',
  );
  return (
    <span className="memory-note__meta">
      {who} · {shortDate(note.updatedAt)}
      {source && (
        <>
          {' · '}
          {t.rich('memory.fromChat', {
            chat: (
              <button type="button" className="memory-link" onClick={() => openChat(source.id)}>
                {displayChatTitle(source.title)}
              </button>
            ),
          })}
        </>
      )}
    </span>
  );
}

const focusDropped = () => !document.activeElement || document.activeElement === document.body;

/**
 * When a field closes and takes focus with it, focus goes to what stands in
 * its place, so Tab carries on from there rather than from the top. Not on a
 * touch screen: there is no Tab to carry on with, and after the on-screen
 * keyboard Safari would ring the button as if it had been tabbed to.
 */
function useFocusWhenClosed<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    const touch = window.matchMedia(MEDIA_QUERIES.touch).matches;
    if (wasOpen.current && !open && focusDropped() && !touch) ref.current?.focus();
    wasOpen.current = open;
  }, [open]);
  return ref;
}

/**
 * Takes a row away (Forget, Restore) and puts focus on the row that takes its
 * place, or on `fallback` (a selector in the page) when it was the last.
 */
export async function removeRow(button: HTMLElement, remove: Promise<void>, fallback: string) {
  const row = button.closest('li');
  const page = button.closest('[role="dialog"]');
  const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector('button');
  await remove;
  const target = next?.isConnected ? next : page?.querySelector<HTMLElement>(fallback);
  if (focusDropped()) target?.focus();
}

/**
 * A plain field in the note's own type: Enter saves, Shift+Enter breaks the
 * line, Escape and an emptied field leave the words as they were.
 */
function TextField({
  text,
  onSave,
  onCancel,
  className,
  label,
  placeholder,
}: {
  text: string;
  onSave: (text: string) => void;
  onCancel: () => void;
  className: string;
  label: string;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(text);
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);
  useEffect(() => {
    const el = ref.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, []);
  return (
    <textarea
      ref={ref}
      className={className}
      aria-label={label}
      value={draft}
      placeholder={placeholder}
      rows={1}
      enterKeyHint="done"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => (draft.trim() ? onSave(draft) : onCancel())}
      onKeyDown={(e) => {
        if (isComposing(e.nativeEvent)) return;
        if (e.key === 'Escape') {
          // Handled here, so the page does not close too.
          e.preventDefault();
          onCancel();
        }
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function NoteRow({ note }: { note: MemoryNote }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const editMemoryNote = useChatStore((s) => s.editMemoryNote);
  const forgetMemoryNote = useChatStore((s) => s.forgetMemoryNote);
  const textRef = useFocusWhenClosed<HTMLButtonElement>(editing);
  return (
    <li className={`memory-note${editing ? ' is-editing' : ''}`}>
      {editing ? (
        <TextField
          className="memory-note__field"
          label={t('memory.note')}
          text={note.text}
          onSave={(text) => {
            void editMemoryNote(note.id, text);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <button
          ref={textRef}
          type="button"
          className="memory-note__text"
          onClick={() => setEditing(true)}
        >
          {note.text}
        </button>
      )}
      <div className="memory-note__foot">
        {editing ? (
          <EditHint />
        ) : (
          <>
            <Provenance note={note} />
            <button
              type="button"
              className="memory-quiet memory-note__forget"
              aria-label={t('memory.forgetNamed', { note: note.text })}
              onClick={(e) =>
                void removeRow(e.currentTarget, forgetMemoryNote(note.id), '.memory-add')
              }
            >
              {t('memory.forget')}
            </button>
          </>
        )}
      </div>
    </li>
  );
}

export function NoteList({ notes }: { notes: MemoryNote[] }) {
  if (!notes.length) return null;
  return (
    <ul className="memory-notes">
      {notes.map((note) => (
        <NoteRow key={note.id} note={note} />
      ))}
    </ul>
  );
}

export function AddNote({ folderId }: { folderId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const addMemoryNote = useChatStore((s) => s.addMemoryNote);
  const addRef = useFocusWhenClosed<HTMLButtonElement>(open);
  if (open)
    return (
      <div className="memory-note is-editing memory-add__field">
        <TextField
          className="memory-note__field"
          label={t('memory.newNote')}
          text=""
          placeholder={t('memory.newNotePlaceholder')}
          onSave={(text) => {
            void addMemoryNote(folderId, text);
            setOpen(false);
          }}
          onCancel={() => setOpen(false)}
        />
        <div className="memory-note__foot">
          <EditHint />
        </div>
      </div>
    );
  return (
    <button ref={addRef} type="button" className="memory-add" onClick={() => setOpen(true)}>
      <PlusIcon className="h-4 w-4" aria-hidden="true" />
      {t('memory.addNote')}
    </button>
  );
}

/** A folder's name, then the line the model reads in its index, which the person may edit. */
export function FolderHead({ folder, level = 1 }: { folder: MemoryFolder; level?: 1 | 2 }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const editMemoryFolder = useChatStore((s) => s.editMemoryFolder);
  const lineRef = useFocusWhenClosed<HTMLButtonElement>(editing);
  const Title = level === 1 ? 'h3' : 'h4';
  return (
    <div className={`memory-head memory-head--${level}`}>
      <Title className="memory-head__title">{folderName(folder)}</Title>
      {editing ? (
        <>
          <TextField
            className="memory-head__field"
            label={t('memory.folderHolds', { folder: folderName(folder) })}
            text={folderDescription(folder)}
            onSave={(description) => {
              void editMemoryFolder(folder.id, { description });
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
          <span className="memory-note__meta">{t('memory.folderLineHint')}</span>
        </>
      ) : (
        <button
          ref={lineRef}
          type="button"
          className="memory-head__line"
          onClick={() => setEditing(true)}
        >
          {folderDescription(folder) || t('memory.folderLinePlaceholder')}
        </button>
      )}
    </div>
  );
}
