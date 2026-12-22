import { memo, useEffect, useRef } from 'react';
import { AssistantMessage } from '@/components/message/AssistantMessage';
import { UserMessage } from '@/components/message/UserMessage';
import { useTranscript } from '@/components/message/transcript';
import { useLongPressSheet } from '@/lib/hooks/useLongPressSheet';
import { useT } from '@/lib/i18n';
import type { Message } from '@/lib/types';
import { cn } from '@/lib/ui/cn';
import styles from './MessageCard.module.css';

/** What sets one message apart from its neighbours; what they share is the transcript's. */
export type MessageCardProps = {
  message: Message;
  isLast: boolean;
  /** This reply is being written, here or in another tab. */
  isWriting: boolean;
  isEditing: boolean;
  /** Its actions sheet is up (a phone's long press). */
  isActive: boolean;
  /** Added while the chat was open, so it moves into place; history does not. */
  arrives: boolean;
  showActions: boolean;
  /** Whether this reply can be regenerated, or this message edited and rerun. */
  canRedo: boolean;
  /** Whether this reply's versions can be switched and deleted. */
  canSwitchVersion: boolean;
};

/** An action taken in the interface, kept as a quiet line: nothing to copy, edit or redo. */
function LedgerLine({ message, arrives }: Pick<MessageCardProps, 'message' | 'arrives'>) {
  const t = useT();
  return (
    <div
      className={cn(styles.messageCard, styles.ledger, arrives && 'motion-fade')}
      data-mid={message.id}
    >
      <p className={styles.ledgerLine}>
        <span className="sr-only">{t('message.youSaid')} </span>
        {message.content}
      </p>
    </div>
  );
}

/**
 * The field or button that had focus goes with the editor: this message's Edit
 * button takes it, rather than leaving it on the page.
 */
function useFocusAfterEditing(isEditing: boolean) {
  const cardRef = useRef<HTMLDivElement>(null);
  const wasEditing = useRef(isEditing);
  useEffect(() => {
    const closed = wasEditing.current && !isEditing;
    wasEditing.current = isEditing;
    if (!closed || (document.activeElement && document.activeElement !== document.body)) return;
    cardRef.current
      ?.querySelector<HTMLElement>('button[data-action="edit"]')
      ?.focus({ preventScroll: true });
  }, [isEditing]);
  return cardRef;
}

function SpokenMessage(props: MessageCardProps) {
  const { message, isActive, isEditing, arrives } = props;
  const t = useT();
  const { isMobile, actions } = useTranscript();
  const cardRef = useFocusAfterEditing(isEditing);
  const longPress = useLongPressSheet({
    enabled: isMobile,
    onLongPress: () => actions.openSheet(message.id),
  });
  const isReply = message.role === 'assistant';

  return (
    <div
      ref={cardRef}
      className={cn(
        'group',
        styles.messageCard,
        isReply ? styles.assistant : styles.user,
        // Your own words rise into place; a reply, already announced by the
        // waiting mark, fades up. History opens still.
        arrives && (isReply ? 'motion-fade' : 'motion-rise'),
        isActive && styles.active,
      )}
      data-mid={message.id}
      // An article, so a screen reader can step from message to message; a
      // label on a plain div is read by none.
      role="article"
      aria-label={t(isReply ? 'message.sheet.reply' : 'message.sheet.yours')}
      onPointerDown={longPress.onPointerDown}
      onPointerMove={longPress.onPointerMove}
      onPointerUp={longPress.onPointerUp}
      onPointerCancel={longPress.onPointerCancel}
    >
      {isReply ? <AssistantMessage {...props} /> : <UserMessage {...props} />}
    </div>
  );
}

export const MessageCard = memo(function MessageCard(props: MessageCardProps) {
  return props.message.role === 'user' && props.message.ledger ? (
    <LedgerLine message={props.message} arrives={props.arrives} />
  ) : (
    <SpokenMessage {...props} />
  );
});
