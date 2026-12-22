import { useMemo } from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { shallow } from 'zustand/shallow';
import { ImageLightbox } from '@/components/ImageLightbox';
import { MessageActionSheet } from '@/components/message/MessageActionSheet';
import { MessageCard } from '@/components/message/MessageCard';
import { TranscriptProvider, type Transcript } from '@/components/message/transcript';
import { useJumpToMessage, usePendingJump } from '@/components/message/useJumpToMessage';
import {
  useArrivals,
  useEndAboveKeyboard,
  useReplyAnnouncement,
} from '@/components/message/useListPresence';
import { useMessageScrolling } from '@/components/message/useMessageScrolling';
import { useMessageWindow } from '@/components/message/useMessageWindow';
import { useTranscriptActions } from '@/components/message/useTranscriptActions';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { useT } from '@/lib/i18n';
import { latestExchangeOnly, playsFromScript } from '@/lib/modules';
import { resolveDisplayPreferences } from '@/lib/settings/chatDefaults';
import { useChatStore } from '@/lib/store';
import {
  selectChatMessagesLoaded,
  selectIsStreamingForChat,
  selectIsTutorEnabledForChat,
  selectMessagesForChat,
  selectRepliesInOtherTab,
} from '@/lib/store/selectors';
import type { Chat } from '@/lib/types';
import { MEDIA_QUERIES } from '@/lib/ui/breakpoints';
import { focusComposer, refocusIfDropped } from '@/lib/ui/focus';
import { replyInProgress } from '@/lib/ui/streaming';

export function MessageList({ chat }: { chat: Chat }) {
  const t = useT();
  const chatId = chat.id;
  const isMobile = useMediaQuery(MEDIA_QUERIES.mobile);
  const {
    saved,
    loaded,
    models,
    chatDefaults,
    debugMode,
    writingHere,
    writtenElsewhere,
    latestOnly,
    scripted,
    followsReply,
  } = useChatStore(
    (s) => ({
      saved: selectMessagesForChat(chatId)(s),
      loaded: selectChatMessagesLoaded(chatId)(s),
      models: s.models,
      chatDefaults: s.ui.chatDefaults,
      debugMode: !!s.ui.debug.mode,
      writingHere: selectIsStreamingForChat(chatId)(s),
      writtenElsewhere: selectRepliesInOtherTab(chatId)(s),
      latestOnly: latestExchangeOnly(s, chatId),
      scripted: playsFromScript(s, chatId),
      // Like every chat app: a reply is written under the sent message, which
      // stays at the top. A tutor chat may follow instead (Settings › Tutor).
      followsReply: selectIsTutorEnabledForChat(chatId)(s) && !!s.ui.tutor?.autoScroll,
    }),
    shallow,
  );
  const messages = useMemo(
    () => saved.filter(({ role, metadata }) => role !== 'user' || !metadata?.hiddenFromUser),
    [saved],
  );
  const last = messages.at(-1);
  const lastReplyId = messages.findLast(({ role }) => role === 'assistant')?.id;
  // The last question and its replies. Only here can a reply's versions switch, and
  // where a module's record follows the transcript, only these can be redone.
  const lastQuestion = saved.findLastIndex(({ role }) => role === 'user');
  const latestExchange = new Set(saved.slice(Math.max(lastQuestion, 0)));
  // A reply another tab is writing reads as in progress here too: its
  // checkpoints on disk would otherwise show it as cut off.
  const { busy, isWriting } = replyInProgress(writingHere, last?.id, writtenElsewhere);

  const list = useTranscriptActions(chatId);
  const { actions, editingId, sheetId, versionToDelete, lightbox } = list;
  const display = useMemo(() => resolveDisplayPreferences(chatDefaults), [chatDefaults]);
  const transcript = useMemo<Transcript>(
    () => ({ chat, models, isMobile, busy, display, debugMode, actions }),
    [chat, models, isMobile, busy, display, debugMode, actions],
  );

  const jumpTo = usePendingJump(chatId);
  const jumpIndex = jumpTo ? messages.findIndex(({ id }) => id === jumpTo) : -1;
  const { visibleItems, hiddenCount, showMore } = useMessageWindow(
    messages,
    chatId,
    jumpIndex < 0 ? undefined : jumpIndex,
  );
  const scrolling = useMessageScrolling({
    messages,
    chatId,
    isStreaming: busy,
    isMobile,
    autoScrollPreference: followsReply,
    placeLedgerLines: scripted,
    suppressInitialBottomScroll: !!jumpTo,
  });
  const { containerRef, contentRef, roomRef, atBottom, showJump } = scrolling;
  useJumpToMessage({
    messageId: jumpTo,
    messages,
    visibleMessages: visibleItems,
    loaded,
    listRef: containerRef,
    scrollToEnd: scrolling.scrollToBottom,
    leaveEnd: scrolling.leaveEnd,
  });
  useEndAboveKeyboard(containerRef, isMobile && atBottom);
  const arrived = useArrivals(chatId, loaded, messages);
  const announcement = useReplyAnnouncement(busy, last);

  const sheetMessage = sheetId ? messages.find(({ id }) => id === sheetId) : undefined;
  const sheetInLatest = !!sheetMessage && latestExchange.has(sheetMessage);

  const deleteVersion = () => {
    list.closeVersionToDelete();
    if (!versionToDelete) return;
    void useChatStore.getState().deleteReplyVersion(versionToDelete);
    // The switch goes with the second-last version: focus stays on the reply.
    const button = (action: string) =>
      document.querySelector(
        `[data-mid="${CSS.escape(versionToDelete)}"] button[data-action="${action}"]`,
      );
    refocusIfDropped(
      () => button('delete-version'),
      () => button('copy'),
    );
  };

  return (
    <TranscriptProvider value={transcript}>
      <div ref={containerRef} className="scroll-area message-list h-full">
        <div className="sr-only" role="status" aria-live="polite">
          {announcement}
        </div>
        <div ref={contentRef} className="message-list__content space-y-2 pb-4">
          {!loaded && messages.length === 0 && (
            // Most chats arrive in a few milliseconds; the line only shows
            // itself (CSS delay) when a read is actually slow.
            <p className="message-list__loading" role="status">
              {t('chat.opening')}
            </p>
          )}
          {hiddenCount > 0 && (
            <div className="flex justify-center py-2">
              <button type="button" className="btn-ghost btn-sm" onClick={showMore}>
                {t('chat.showEarlier', { count: hiddenCount })}
              </button>
            </div>
          )}
          {visibleItems.map((message) => (
            <MessageCard
              key={message.id}
              message={message}
              isLast={message === last}
              isWriting={isWriting(message.id)}
              isEditing={message.id === editingId}
              isActive={message.id === sheetId}
              arrives={arrived(message.id)}
              // A phone has no hover: the latest reply keeps its actions in view,
              // as phone chat apps do, and older ones answer a long press.
              showActions={!isMobile || message.id === lastReplyId}
              canRedo={!scripted && (!latestOnly || latestExchange.has(message))}
              canSwitchVersion={latestExchange.has(message)}
            />
          ))}
        </div>
        {/* The room under a turn just sent, so its message can stand at the top.
            Outside the content, so sizing it never resizes what is observed. */}
        <div ref={roomRef} aria-hidden="true" />

        {/* Not over a message being edited, whose box it covered. */}
        {showJump && !editingId && (
          <div className="jump-to-latest">
            <button
              type="button"
              className="btn-float motion-rise pointer-events-auto"
              aria-label={t('chat.scrollToBottom')}
              title={t('chat.scrollToBottom')}
              onClick={() => {
                scrolling.jumpToLatest();
                // The button goes away once the list is at the bottom, and focus
                // would fall to the page; the composer is where the reader goes
                // next. Not on a phone, where focus would raise the keyboard.
                if (!isMobile) focusComposer();
              }}
            >
              <ChevronDownIcon className="h-4 w-4" />
            </button>
          </div>
        )}

        {isMobile && (
          <MessageActionSheet
            message={sheetMessage}
            isEditing={!!sheetId && sheetId === editingId}
            onClose={list.closeSheet}
            canRedo={!scripted && (!latestOnly || sheetInLatest)}
            canSwitchVersion={sheetInLatest}
          />
        )}
        <ConfirmDialog
          open={!!versionToDelete}
          title={t('versions.deleteTitle')}
          description={t('versions.deleteBody')}
          onCancel={list.closeVersionToDelete}
          onConfirm={deleteVersion}
        />
        {lightbox && (
          <ImageLightbox
            images={lightbox.images}
            initialIndex={lightbox.index}
            onClose={list.closeLightbox}
          />
        )}
      </div>
    </TranscriptProvider>
  );
}
