import {
  ArrowPathIcon,
  PencilSquareIcon,
  ShieldExclamationIcon,
} from '@heroicons/react/24/outline';
import { FailedReplyNotice } from '@/components/message/FailedReplyNotice';
import { useTranscript } from '@/components/message/transcript';
import { useT } from '@/lib/i18n';
import type { Message } from '@/lib/types';
import { replyEndingNote } from '@/lib/ui/replyEnding';

type NoticeProps = { message: Message; hasModuleContent: boolean };

/** How the reply ended, when it did not simply finish. */
function EndingNote({ message, hasModuleContent }: NoticeProps) {
  const note = replyEndingNote(message, hasModuleContent);
  if (!note) return null;
  const written = !!message.content.trim() || hasModuleContent;
  if (message.cutOff === 'failed') return <FailedReplyNotice message={message} written={written} />;
  if (written) return <p className="px-4 pb-2 text-xs italic text-fg-muted">{note}</p>;
  // With no words before it the note is the reply: said at the reply's size.
  return (
    <div className="px-4 pt-3 pb-2">
      <div className="markdown">
        <p className="italic text-fg-muted">{note}</p>
      </div>
    </div>
  );
}

function TryAgain({ replyId, className }: { replyId: string; className: string }) {
  const t = useT();
  const { actions } = useTranscript();
  return (
    <button type="button" className={className} onClick={() => actions.regenerate(replyId)}>
      <ArrowPathIcon className="h-3.5 w-3.5" />
      {t('message.tryAgain')}
    </button>
  );
}

/** The provider's safety classifier stopped the reply: what happened, and the ways on. */
function FilteredNotice({ message, canRedo }: { message: Message; canRedo: boolean }) {
  const t = useT();
  const { busy, actions } = useTranscript();
  return (
    <div className="px-4 pb-3 pt-1">
      <div className="message-notice">
        <div className="flex items-start gap-2.5">
          <ShieldExclamationIcon
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: 'var(--color-danger)' }}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold" style={{ color: 'var(--color-danger)' }}>
              {t('message.filtered.title')}
            </p>
            <p className="text-xs text-fg-muted">
              {t(message.content.trim() ? 'message.filtered.cutShort' : 'message.filtered.blocked')}
              {message.stopPolicy
                ? ` ${t('message.filtered.reason', { reason: message.stopPolicy })}`
                : ''}
            </p>
          </div>
        </div>
        {!busy && canRedo && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-6">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => actions.editQuestionBefore(message.id)}
            >
              <PencilSquareIcon className="h-3.5 w-3.5" />
              {t('message.editMessage')}
            </button>
            <TryAgain replyId={message.id} className="btn-ghost btn-sm" />
          </div>
        )}
      </div>
    </div>
  );
}

/** What a finished reply has to say about itself, under its words. */
export function ReplyNotices({
  message,
  hasModuleContent,
  isLast,
  canRedo,
}: NoticeProps & { isLast: boolean; canRedo: boolean }) {
  const { busy } = useTranscript();
  const filtered = message.finishReason === 'content_filter';
  const empty = !message.content.trim() && !hasModuleContent;
  return (
    <>
      <EndingNote message={message} hasModuleContent={hasModuleContent} />
      {filtered && <FilteredNotice message={message} canRedo={canRedo} />}
      {isLast && empty && !filtered && !busy && (
        <div className="px-4 pb-2">
          <TryAgain replyId={message.id} className="btn-outline btn-sm" />
        </div>
      )}
    </>
  );
}
