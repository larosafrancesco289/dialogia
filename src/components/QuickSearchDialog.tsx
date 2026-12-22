import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { shallow } from 'zustand/shallow';
import {
  AcademicCapIcon,
  ChatBubbleLeftIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import { DialogOverlay, DialogPortal, DialogSurface } from '@/components/ui/Dialog';
import { useChatStore } from '@/lib/store';
import { matchMessage, tokenizeQuery, type MessageSearchRecord } from '@/lib/messages/search';
import { repository } from '@/lib/db';
import { useBackToClose } from '@/lib/hooks/useBackToClose';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { useModalFocus } from '@/lib/hooks/useModalFocus';
import { getHighlightSegments } from '@/lib/models/search';
import { buildMessageHits, searchChats, type MessageSearchHit } from '@/lib/ui/chatSearch';
import { displayChatTitle } from '@/lib/ui/chatTitle';
import { MEDIA_QUERIES } from '@/lib/ui/breakpoints';
import { focusComposer, indexForKey } from '@/lib/ui/focus';
import { shortDate } from '@/lib/ui/shortDate';
import { useT } from '@/lib/i18n';

// Minimum query length before scanning message bodies in IndexedDB.
const MIN_MESSAGE_QUERY = 2;
const SEARCH_DEBOUNCE_MS = 120;

type QuickSearchItem =
  | { kind: 'chat'; id: string; chatId: string; title: string; isTutor: boolean; updatedAt: number }
  | { kind: 'message'; id: string; hit: MessageSearchHit };

function Highlighted({ text, words }: { text: string; words: string[] }) {
  if (words.length === 0) return <>{text}</>;
  return (
    <>
      {getHighlightSegments(text, words).map((segment, index) =>
        segment.highlight ? (
          <mark key={index} className="model-row__match">
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

/** Messages in memory, which may hold words not saved yet. */
const searchLoaded = (terms: string[]): MessageSearchRecord[] =>
  Object.values(useChatStore.getState().messagesByChatId)
    .flat()
    .flatMap((message) => matchMessage(message, terms) ?? []);

export function QuickSearchDialog() {
  const t = useT();
  const { chats, selectedChatId, selectChat, setUI } = useChatStore(
    (s) => ({
      chats: s.chats,
      selectedChatId: s.selectedChatId,
      selectChat: s.selectChat,
      setUI: s.setUI,
    }),
    shallow,
  );

  // Asked from the sidebar's search, it goes on from the words typed there.
  const [query, setQuery] = useState(() => useChatStore.getState().ui.quickSearchQuery ?? '');
  // Those words are for this opening alone, however it is closed.
  useEffect(() => setUI({ quickSearchQuery: undefined }), [setUI]);
  const isMobile = useMediaQuery(MEDIA_QUERIES.mobile);
  const [messageHits, setMessageHits] = useState<MessageSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const chatsRef = useRef(chats);
  chatsRef.current = chats;
  const listId = useId();
  const chatsHeadingId = useId();
  const messagesHeadingId = useId();
  const optionIdPrefix = useId();

  const close = useCallback(() => {
    setUI({ quickSearchOpen: false });
  }, [setUI]);

  useBackToClose(true, close);
  useModalFocus(true, surfaceRef, { initialFocus: inputRef, onEscape: close });

  const trimmed = query.trim();
  const terms = useMemo(() => tokenizeQuery(trimmed), [trimmed]);
  const chatMatches = useMemo(() => searchChats(chats, trimmed, 8), [chats, trimmed]);

  useEffect(() => {
    if (trimmed.length < MIN_MESSAGE_QUERY) {
      setMessageHits([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      const show = (found: MessageSearchRecord[]) =>
        setMessageHits(buildMessageHits(found, chatsRef.current, trimmed));
      // What is in memory shows at once; the rest of the history follows.
      const loaded = searchLoaded(terms);
      if (loaded.length) show(loaded);
      repository
        .searchMessages(trimmed, { isCancelled: () => cancelled })
        .catch((): MessageSearchRecord[] => [])
        .then((stored) => {
          if (cancelled) return;
          show([...loaded, ...stored]);
          setSearching(false);
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [terms, trimmed]);

  const items = useMemo<QuickSearchItem[]>(() => {
    const chatItems: QuickSearchItem[] = chatMatches.map((chat) => ({
      kind: 'chat',
      id: `chat:${chat.id}`,
      chatId: chat.id,
      title: displayChatTitle(chat.title),
      isTutor: chat.settings.features.tutor?.enabled === true,
      updatedAt: chat.updatedAt ?? chat.createdAt,
    }));
    const messageItems: QuickSearchItem[] = messageHits.map((hit) => ({
      kind: 'message',
      id: `msg:${hit.messageId}`,
      hit,
    }));
    return [...chatItems, ...messageItems];
  }, [chatMatches, messageHits]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmed]);

  const clampedActive = items.length > 0 ? Math.min(activeIndex, items.length - 1) : -1;

  useEffect(() => {
    if (clampedActive < 0) return;
    optionRefs.current[clampedActive]?.scrollIntoView({ block: 'nearest' });
  }, [clampedActive]);

  const choose = useCallback(
    (item: QuickSearchItem) => {
      const isChat = item.kind === 'chat';
      selectChat(isChat ? item.chatId : item.hit.chatId);
      setUI({
        quickSearchOpen: false,
        // Whatever search was opened over gives way to the chat it found.
        showSettings: false,
        memoryOpen: false,
        mobile: { drawerOpen: false },
        ...(isChat
          ? {}
          : {
              jumpToMessage: {
                chatId: item.hit.chatId,
                messageId: item.hit.messageId,
                nonce: Date.now(),
              },
            }),
      });
      // Not on a phone, where focus would raise the keyboard over the chat.
      if (isChat && !isMobile) requestAnimationFrame(() => focusComposer());
    },
    [isMobile, selectChat, setUI],
  );

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    // Enter and Escape belong to the input method while a conversion is open
    // (Japanese, Chinese, Korean): they confirm or cancel it, never a result.
    // Safari ends the composition first and sends that key as keyCode 229.
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (query) {
        setQuery('');
        return;
      }
      close();
      return;
    }
    if (event.key === 'Enter' && clampedActive >= 0) {
      const target = items[clampedActive];
      if (!target) return;
      event.preventDefault();
      choose(target);
      return;
    }
    const next = indexForKey(event.key, clampedActive, items.length, 'vertical');
    if (next !== null) {
      event.preventDefault();
      setActiveIndex(next);
    }
  };

  const chatCount = chatMatches.length;
  const activeOptionId = clampedActive >= 0 ? `${optionIdPrefix}-${clampedActive}` : undefined;

  return (
    <DialogPortal>
      <DialogOverlay className="scrim z-[80]" onClose={close}>
        <div className="quick-search-scroller fixed inset-0 z-[85] flex items-start justify-center pointer-events-none">
          <DialogSurface
            className="dialog dialog--rise quick-search pointer-events-auto"
            ariaLabel={t('quickSearch.title')}
            surfaceRef={surfaceRef}
          >
            <div className="model-picker__search">
              <MagnifyingGlassIcon className="model-picker__search-icon" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                className="model-picker__input"
                value={query}
                placeholder={t('quickSearch.placeholder')}
                aria-label={t('quickSearch.placeholder')}
                role="combobox"
                aria-expanded={items.length > 0}
                aria-autocomplete="list"
                aria-controls={listId}
                aria-activedescendant={activeOptionId}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onInputKeyDown}
              />
            </div>

            <div
              id={listId}
              className="model-picker__list quick-search__list"
              role="listbox"
              aria-label={t('quickSearch.results')}
            >
              {chatCount > 0 && (
                <div
                  className="model-picker__section"
                  role="group"
                  aria-labelledby={chatsHeadingId}
                >
                  <div id={chatsHeadingId} className="model-picker__heading">
                    {t(trimmed ? 'quickSearch.chats' : 'quickSearch.recent')}
                  </div>
                  {items.slice(0, chatCount).map((item, idx) => {
                    if (item.kind !== 'chat') return null;
                    const active = idx === clampedActive;
                    const selected = item.chatId === selectedChatId;
                    return (
                      <button
                        key={item.id}
                        id={`${optionIdPrefix}-${idx}`}
                        ref={(el) => {
                          optionRefs.current[idx] = el;
                        }}
                        type="button"
                        role="option"
                        tabIndex={-1}
                        aria-selected={active}
                        className={`model-row quick-search__row${active ? ' is-active' : ''}${selected ? ' is-selected' : ''}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => choose(item)}
                      >
                        {item.isTutor ? (
                          <AcademicCapIcon className="quick-search__icon" aria-hidden="true" />
                        ) : (
                          <ChatBubbleLeftIcon className="quick-search__icon" aria-hidden="true" />
                        )}
                        <span className="model-row__main">
                          <span className="model-row__name">
                            <Highlighted text={item.title} words={terms} />
                          </span>
                        </span>
                        <span className="quick-search__date">{shortDate(item.updatedAt)}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {trimmed.length >= MIN_MESSAGE_QUERY && (
                <div
                  className="model-picker__section"
                  role="group"
                  aria-labelledby={messagesHeadingId}
                >
                  <div id={messagesHeadingId} className="model-picker__heading">
                    {t('quickSearch.messages')}
                  </div>
                  {messageHits.length > 0 ? (
                    items.slice(chatCount).map((item, offset) => {
                      if (item.kind !== 'message') return null;
                      const idx = chatCount + offset;
                      const active = idx === clampedActive;
                      return (
                        <button
                          key={item.id}
                          id={`${optionIdPrefix}-${idx}`}
                          ref={(el) => {
                            optionRefs.current[idx] = el;
                          }}
                          type="button"
                          role="option"
                          tabIndex={-1}
                          aria-selected={active}
                          className={`model-row quick-search__row quick-search__row--message${active ? ' is-active' : ''}`}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => choose(item)}
                        >
                          <DocumentTextIcon className="quick-search__icon" aria-hidden="true" />
                          <span className="model-row__main">
                            <span className="quick-search__hit-head">
                              <span className="model-row__name">{item.hit.chatTitle}</span>
                              <span className="quick-search__date">
                                {shortDate(item.hit.createdAt)}
                              </span>
                            </span>
                            <span className="quick-search__excerpt">
                              <Highlighted text={item.hit.excerpt} words={terms} />
                            </span>
                          </span>
                        </button>
                      );
                    })
                  ) : searching ? (
                    <p className="model-picker__empty" role="status">
                      {t('quickSearch.searching')}
                    </p>
                  ) : null}
                </div>
              )}

              {items.length === 0 && !searching && (
                <p className="model-picker__empty" role="status">
                  {trimmed ? t('quickSearch.empty', { query: trimmed }) : t('quickSearch.noChats')}
                </p>
              )}
            </div>

            <div className="quick-search__footer" aria-hidden="true">
              <span>{t('quickSearch.hint')}</span>
            </div>
          </DialogSurface>
        </div>
      </DialogOverlay>
    </DialogPortal>
  );
}
