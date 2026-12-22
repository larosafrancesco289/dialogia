import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { PencilSquareIcon } from '@heroicons/react/24/outline';
import { Markdown } from '@/components/Markdown';
import { CopyMessageButton } from '@/components/message/CopyMessageButton';
import { ActionButton, MessageActions } from '@/components/message/MessageActions';
import { MessageAttachments } from '@/components/message/MessageAttachments';
import type { MessageCardProps } from '@/components/message/MessageCard';
import { MessageEditor } from '@/components/message/MessageEditor';
import { useTranscript } from '@/components/message/transcript';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/ui/cn';
import { USER_MESSAGE_MAX_LINES, exceedsClamp, mightNeedClamp } from '@/lib/ui/userMessageClamp';

const CLAMP_STYLE = { '--user-clamp-lines': USER_MESSAGE_MAX_LINES } as CSSProperties;

/**
 * A long message folds to its first lines, measured as rendered (widths and
 * wrapping differ), with a quiet toggle to read the rest. Never while editing.
 */
function useUserMessageClamp(content: string, isEditing: boolean) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const candidate = !isEditing && mightNeedClamp(content);

  // Before paint, so a long message never shows at full height first.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!candidate || !body) {
      setOverflows(false);
      return;
    }
    const measure = () => {
      const lineHeight = parseFloat(getComputedStyle(body).lineHeight);
      setOverflows(exceedsClamp(body.scrollHeight, lineHeight));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    return () => observer.disconnect();
  }, [candidate, content]);

  return { bodyRef, clamped: overflows && !expanded, overflows, expanded, setExpanded };
}

export function UserMessage({ message, isEditing, showActions, canRedo }: MessageCardProps) {
  const t = useT();
  const { isMobile, actions } = useTranscript();
  const clamp = useUserMessageClamp(message.content, isEditing);
  const bodyId = useId();

  const toggleClamp = () => {
    clamp.setExpanded((open) => !open);
    if (!clamp.expanded) return;
    // Folding a long message pulls its end up past the reader; bring
    // its start back into view if it has scrolled off.
    requestAnimationFrame(() => {
      const body = clamp.bodyRef.current;
      if (body && body.getBoundingClientRect().top < 0) {
        body.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    });
  };

  return (
    <div>
      {showActions && !isEditing && (
        <MessageActions isMobile={isMobile}>
          <CopyMessageButton content={message.content} />
          {canRedo && (
            <ActionButton
              icon={<PencilSquareIcon className="h-4 w-4" />}
              title={t('message.edit')}
              ariaLabel={t('message.editMessage')}
              action="edit"
              onClick={() => actions.startEditing(message.id)}
            />
          )}
        </MessageActions>
      )}

      <MessageAttachments attachments={message.attachments} variant="user" />

      <div
        ref={clamp.bodyRef}
        id={bodyId}
        data-words
        className={cn('message-user-body', clamp.clamped && 'is-clamped')}
        style={clamp.overflows ? CLAMP_STYLE : undefined}
      >
        {isEditing ? <MessageEditor message={message} /> : <Markdown content={message.content} />}
      </div>
      {clamp.overflows && !isEditing && (
        <button
          type="button"
          className="message-user-toggle"
          aria-expanded={clamp.expanded}
          aria-controls={bodyId}
          onClick={toggleClamp}
        >
          {t(clamp.expanded ? 'message.showLess' : 'message.showAll')}
        </button>
      )}
    </div>
  );
}
