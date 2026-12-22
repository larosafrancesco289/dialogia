import { useRef } from 'react';
import {
  ArrowUturnRightIcon,
  PencilSquareIcon,
  SpeakerWaveIcon,
  StopIcon,
} from '@heroicons/react/24/outline';
import type { MarkdownCitationSource } from '@/components/Markdown';
import { CopyMessageButton } from '@/components/message/CopyMessageButton';
import { ActionButton } from '@/components/message/MessageActions';
import { MessageColophon } from '@/components/message/MessageColophon';
import { RegenerateMenu } from '@/components/message/RegenerateMenu';
import { ReplyVersionSwitch } from '@/components/message/ReplyVersionSwitch';
import { ReplySources } from '@/components/message/SourcesEntry';
import { useTranscript } from '@/components/message/transcript';
import { useT } from '@/lib/i18n';
import { versionCount } from '@/lib/messages/versions';
import { canReadAloud, toggleReadAloud, useReadingAloud } from '@/lib/speech/readAloud';
import type { Message } from '@/lib/types';
import { cn } from '@/lib/ui/cn';
import styles from './MessageCard.module.css';

type ReplyFooterProps = {
  message: Message;
  sources?: MarkdownCitationSource[];
  /** The latest reply keeps its footer in view; an older one shows it on hover. */
  isLast: boolean;
  /** Written while it was on screen: the footer fades in as the words end. */
  fadesIn: boolean;
  showActions: boolean;
  canRedo: boolean;
  canSwitchVersion: boolean;
};

function ReplyActions({
  message,
  canRedo,
  canSwitchVersion,
}: Pick<ReplyFooterProps, 'message' | 'canRedo' | 'canSwitchVersion'>) {
  const t = useT();
  const { busy, actions } = useTranscript();
  const reading = useReadingAloud(message.id);
  // A canned greeting was never generated: nothing to redo, branch from or edit.
  const canned = !!message.tutorWelcome;
  const ReadIcon = reading ? StopIcon : SpeakerWaveIcon;
  return (
    <div className="message-actions__group">
      {versionCount(message) > 1 && (
        <ReplyVersionSwitch
          message={message}
          canSwitch={canSwitchVersion}
          disabled={busy}
          onDelete={actions.askToDeleteVersion}
        />
      )}
      <CopyMessageButton content={message.content} />
      {canReadAloud() && message.content.trim() && (
        <ActionButton
          icon={<ReadIcon className="h-4 w-4" />}
          title={t(reading ? 'message.stopReading' : 'message.readAloud')}
          action="read-aloud"
          className={reading ? 'is-live' : undefined}
          onClick={() => toggleReadAloud(message.id, message.content)}
        />
      )}
      {canRedo && !canned && (
        <RegenerateMenu
          onChoose={(modelId) => actions.regenerate(message.id, modelId)}
          disabled={busy}
          replyModelId={message.model}
        />
      )}
      {!canned && (
        <ActionButton
          icon={<ArrowUturnRightIcon className="h-4 w-4" />}
          title={t('message.branch')}
          onClick={() => actions.branch(message.id)}
          disabled={busy}
        />
      )}
      {!canned && !busy && (
        <ActionButton
          icon={<PencilSquareIcon className="h-4 w-4" />}
          title={t('message.edit')}
          ariaLabel={t('message.editReply')}
          action="edit"
          onClick={() => actions.startEditing(message.id)}
        />
      )}
    </div>
  );
}

/**
 * The reply's footer: its actions where the eye finishes reading, then which model
 * wrote it, then its sources.
 */
export function ReplyFooter({
  message,
  sources,
  isLast,
  fadesIn,
  showActions,
  canRedo,
  canSwitchVersion,
}: ReplyFooterProps) {
  const { chat, models, display } = useTranscript();
  const reading = useReadingAloud(message.id);
  // Tried again with another model, say: the colophon names it even without its stats.
  const byAnotherModel =
    !message.tutorWelcome && !!message.model && message.model !== chat.settings.modelId;
  const showColophon = display.showStats || byAnotherModel;
  // An empty version still has a footer: the way back to the others is in it.
  if (!message.content.trim() && versionCount(message) < 2) return null;
  if (!showActions && !showColophon && !sources) return null;
  return (
    <div
      className={cn(
        'message-foot px-4',
        // Kept in view while the reply is read aloud, so its stop is at hand.
        isLast || reading ? fadesIn && 'motion-fade' : styles.footOnHover,
      )}
    >
      {showActions && (
        <ReplyActions message={message} canRedo={canRedo} canSwitchVersion={canSwitchVersion} />
      )}
      {showColophon && (
        <MessageColophon message={message} chat={chat} models={models} stats={display.showStats} />
      )}
      {sources && <ReplySources sources={sources} />}
    </div>
  );
}

/** Whether a reply was being written at any time since it came on screen. */
export function useWrittenHere(isWriting: boolean): boolean {
  const written = useRef(false);
  if (isWriting) written.current = true;
  return written.current;
}
