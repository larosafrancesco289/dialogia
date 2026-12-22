import { useEffect, useMemo } from 'react';
import { shallow } from 'zustand/shallow';
import { MemoryWrites } from '@/components/memory/MemoryWrites';
import { MessageAttachments } from '@/components/message/MessageAttachments';
import type { MessageCardProps } from '@/components/message/MessageCard';
import { MessageEditor } from '@/components/message/MessageEditor';
import { MessagePanels } from '@/components/message/MessagePanels';
import { ReplyBody } from '@/components/message/ReplyBody';
import { ReplyFooter, useWrittenHere } from '@/components/message/ReplyFooter';
import { ReplyNotices } from '@/components/message/ReplyNotices';
import { MessageModuleSlot } from '@/components/ModuleSlot';
import { messageHasModuleContent } from '@/lib/modules';
import { stopReadAloud } from '@/lib/speech/readAloud';
import { useChatStore } from '@/lib/store';
import type { Message } from '@/lib/types';
import { cn } from '@/lib/ui/cn';
import { resolveMessageSources } from '@/lib/ui/messageSources';

/** What the store keeps beside a reply, by its id, for as long as the tab is open. */
function useReplyExtras(message: Message) {
  return useChatStore(
    (s) => ({
      // A reply whose content is a module's (a card) is not empty, words or not.
      hasModuleContent: messageHasModuleContent(s, message),
      searchEntry: s.ui.search.tavilyByMessageId?.[message.id],
      requestBody: s.ui.debug.byMessageId?.[message.id]?.body,
      // The provider was busy: when this reply's request goes out again.
      retryAt: s.ui.retryAtByMessageId?.[message.id],
    }),
    shallow,
  );
}

/**
 * A reply read aloud stops when it goes from the screen (another chat opened, say),
 * changes its words (edited, or another version shown), or is written again.
 */
function useReadingStops(messageId: string, content: string, isWriting: boolean) {
  useEffect(() => () => stopReadAloud(messageId), [messageId, content]);
  useEffect(() => {
    if (isWriting) stopReadAloud(messageId);
  }, [isWriting, messageId]);
}

export function AssistantMessage({
  message,
  isLast,
  isWriting: writtenNow,
  isEditing,
  showActions,
  canRedo,
  canSwitchVersion,
}: MessageCardProps) {
  const { hasModuleContent, searchEntry, requestBody, retryAt } = useReplyExtras(message);
  const isWriting = writtenNow && isLast;
  const writtenHere = useWrittenHere(isWriting);
  useReadingStops(message.id, message.content, writtenNow);

  // A tool-based search's results, or a provider-native search's citations: the
  // reasoning line, the footer and the reply's [n] links all read this one list.
  const { annotations, searchSources } = message;
  const sources = useMemo(
    () => resolveMessageSources({ searchEntry, searchSources, annotations }),
    [searchEntry, searchSources, annotations],
  );
  const cited = sources?.results?.length ? sources.results : undefined;
  const settled = !writtenNow && !isEditing;

  return (
    <div
      className={cn(
        'message-content-anchor message-content-anchor--assistant',
        isEditing && 'message-content-anchor--editing',
      )}
    >
      <MessagePanels
        message={message}
        sources={sources}
        requestBody={requestBody}
        isWriting={isWriting}
        isLast={isLast}
      />
      <MessageAttachments attachments={message.attachments} />

      <div className="px-4 py-3" data-words>
        {isEditing ? (
          <MessageEditor message={message} />
        ) : (
          <ReplyBody
            message={message}
            sources={cited}
            isWriting={isWriting}
            hasModuleContent={hasModuleContent}
            retryAt={retryAt}
          />
        )}
      </div>

      {/* Under the reply once it is written, never above an answer still to come. */}
      {!isEditing && !isWriting && <MemoryWrites message={message} />}
      {settled && (
        <ReplyNotices
          message={message}
          hasModuleContent={hasModuleContent}
          isLast={isLast}
          canRedo={canRedo}
        />
      )}
      {!writtenNow && <MessageModuleSlot slot="messagePanel" message={message} />}
      {settled && (
        <>
          <MessageModuleSlot slot="messageFooter" message={message} />
          <ReplyFooter
            message={message}
            sources={cited}
            isLast={isLast}
            fadesIn={writtenHere}
            showActions={showActions}
            canRedo={canRedo}
            canSwitchVersion={canSwitchVersion}
          />
          <MessageModuleSlot slot="messageAfter" message={message} />
        </>
      )}
    </div>
  );
}
