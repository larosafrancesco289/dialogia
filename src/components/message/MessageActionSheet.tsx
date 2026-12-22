import { useEffect, useRef, useState } from 'react';
import {
  ArrowPathIcon,
  ArrowUturnRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardIcon,
  CursorArrowRaysIcon,
  PencilSquareIcon,
  SpeakerWaveIcon,
  StopIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import type { Message } from '@/lib/types';
import { useTranscript } from '@/components/message/transcript';
import { copyText } from '@/lib/clipboard';
import { useChatStore } from '@/lib/store';
import { shownVersionIndex, versionCount } from '@/lib/messages/versions';
import { BottomSheet, SheetItem } from '@/components/ui/BottomSheet';
import { Markdown } from '@/components/Markdown';
import { plainExcerpt } from '@/lib/markdown/plainText';
import { useT } from '@/lib/i18n';
import { canReadAloud, toggleReadAloud, useReadingAloud } from '@/lib/speech/readAloud';

type MessageActionSheetProps = {
  /** The long-pressed message; none while the sheet is down. */
  message?: Message;
  isEditing: boolean;
  onClose: () => void;
  /** Whether the message can be regenerated, or (a user message) edited and rerun. */
  canRedo: boolean;
  /** Whether the reply's versions can be switched and deleted. */
  canSwitchVersion: boolean;
};

/**
 * What a long press on a message offers on a phone. A long press there is
 * the sheet's, not the browser's, so "Select text" opens the words on a
 * page of their own where they can be selected like any text.
 */
export function MessageActionSheet({
  message,
  isEditing,
  onClose,
  canRedo,
  canSwitchVersion,
}: MessageActionSheetProps) {
  const t = useT();
  const { busy, actions } = useTranscript();
  const [selecting, setSelecting] = useState<Message | null>(null);
  const showReplyVersion = useChatStore((s) => s.showReplyVersion);
  const openedOn = useRef<string | null>(null);
  const reading = useReadingAloud(message?.id ?? '');
  const messageId = message?.id;

  // A new long press starts on the actions, never on an old selection page.
  useEffect(() => {
    if (!messageId) return;
    openedOn.current = messageId;
    setSelecting(null);
  }, [messageId]);

  // The long-pressed message opened the sheet: closing puts focus back on it,
  // so the reader is where they were. It is not a control, so it holds focus
  // (tabIndex -1) only until focus moves on.
  const backToMessage = () => {
    const id = openedOn.current;
    const card = id ? document.querySelector<HTMLElement>(`[data-mid="${CSS.escape(id)}"]`) : null;
    if (!card || card.hasAttribute('tabindex')) return card;
    card.tabIndex = -1;
    card.addEventListener('blur', () => card.removeAttribute('tabindex'), { once: true });
    return card;
  };

  // The row goes with the sheet, so it cannot say it worked as a button does.
  const copyAndSay = async (words: string) => {
    if (await copyText(words)) useChatStore.getState().setNotice(t('message.copied'), 'success');
  };

  /** Closes the sheet with the action, which is how every row but the versions' works. */
  const andClose = (act: () => void) => () => {
    act();
    onClose();
  };
  const isAssistant = message?.role === 'assistant';
  // A canned greeting was never generated: nothing to edit, redo or branch from.
  const canned = !!message?.tutorWelcome;
  // Headed, like a chat's sheet, by what it acts on: the message's opening
  // words, in the voice they were written in.
  const excerpt = message?.content ? plainExcerpt(message.content) : '';
  const title = (
    <span className={isAssistant ? undefined : 'bottom-sheet__title--voice'}>
      {excerpt || t(isAssistant ? 'message.sheet.reply' : 'message.sheet.yours')}
    </span>
  );
  // The sheet stays up while the versions turn, its title following the words.
  const versions = message && isAssistant && canSwitchVersion ? versionCount(message) : 1;
  const shown = message ? shownVersionIndex(message) : 0;

  return (
    <>
      <BottomSheet
        open={!!message && !selecting}
        label={t(isAssistant ? 'message.sheet.replyActions' : 'message.sheet.messageActions')}
        title={title}
        onClose={onClose}
        returnFocus={backToMessage}
      >
        {message && (
          <>
            <SheetItem
              icon={<ClipboardIcon />}
              onClick={andClose(() => void copyAndSay(message.content))}
            >
              {t('message.copy')}
            </SheetItem>
            {message.content && (
              <SheetItem icon={<CursorArrowRaysIcon />} onClick={() => setSelecting(message)}>
                {t('message.selectText')}
              </SheetItem>
            )}
            {isAssistant && message.content.trim() && canReadAloud() && (
              <SheetItem
                icon={reading ? <StopIcon /> : <SpeakerWaveIcon />}
                onClick={andClose(() => toggleReadAloud(message.id, message.content))}
              >
                {t(reading ? 'message.stopReading' : 'message.readAloud')}
              </SheetItem>
            )}
            {/* Editing a reply's text reruns nothing; editing a user message reruns its reply. */}
            {!canned && (isAssistant || canRedo) && (
              <SheetItem
                icon={<PencilSquareIcon />}
                disabled={isEditing}
                onClick={andClose(() => actions.startEditing(message.id))}
              >
                {t(isEditing ? 'message.editing' : 'message.edit')}
              </SheetItem>
            )}
            {isAssistant && !canned && canRedo && (
              <SheetItem
                icon={<ArrowPathIcon />}
                onClick={andClose(() => actions.regenerate(message.id))}
              >
                {t('message.tryAgain')}
              </SheetItem>
            )}
            {isAssistant && !canned && (
              <SheetItem
                icon={<ArrowUturnRightIcon />}
                disabled={busy}
                onClick={andClose(() => actions.branch(message.id))}
              >
                {t('message.branch')}
              </SheetItem>
            )}
            {!canned && versions > 1 && (
              <>
                <SheetItem
                  icon={<ChevronLeftIcon />}
                  disabled={busy || shown === 0}
                  onClick={() => void showReplyVersion(message.id, shown - 1)}
                >
                  {t('versions.previous')}
                </SheetItem>
                <SheetItem
                  icon={<ChevronRightIcon />}
                  disabled={busy || shown === versions - 1}
                  onClick={() => void showReplyVersion(message.id, shown + 1)}
                >
                  {t('versions.next')}
                </SheetItem>
                <SheetItem
                  icon={<TrashIcon />}
                  danger
                  disabled={busy}
                  onClick={andClose(() => actions.askToDeleteVersion(message.id))}
                >
                  {t('versions.deleteNumbered', { at: shown + 1, count: versions })}
                </SheetItem>
              </>
            )}
          </>
        )}
      </BottomSheet>

      <BottomSheet
        open={!!selecting}
        label={t('message.selectText')}
        title={t('message.selectText')}
        returnFocus={backToMessage}
        onClose={() => {
          setSelecting(null);
          onClose();
        }}
      >
        {/* A reply as it reads, set in its own type; your words as typed. */}
        {selecting?.role === 'assistant' ? (
          <div className="select-text is-reply">
            <Markdown content={selecting.content} />
          </div>
        ) : (
          <div className="select-text">{selecting?.content}</div>
        )}
      </BottomSheet>
    </>
  );
}
