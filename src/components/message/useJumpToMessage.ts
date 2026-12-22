// Module: message/useJumpToMessage
// Responsibility: Bring a message picked in quick search into view, at the words it was found
// by, and mark both for a moment, once its chat's messages have loaded and it is on the page.

import { useEffect, useRef, type RefObject } from 'react';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { useChatStore } from '@/lib/store';
import type { Message } from '@/lib/types';
import { findWords, markWords, unmarkWords } from '@/lib/ui/foundWords';

const MARKED_CLASS = 'is-jump-highlight';
const MARKED_MS = 1800;
/** The words are smaller, and what the eye is looking for. */
const WORDS_MARKED_MS = 5000;

/** Marks one message at a time, and words in it, for a while, whatever re-renders meanwhile. */
function useMark() {
  const marked = useRef<{ element: HTMLElement; timers: ReturnType<typeof setTimeout>[] }>();
  const clear = () => {
    if (!marked.current) return;
    const { element, timers } = marked.current;
    timers.forEach(clearTimeout);
    element.classList.remove(MARKED_CLASS);
    unmarkWords();
    marked.current = undefined;
  };
  useEffect(() => clear, []);
  return (element: HTMLElement, words?: Range) => {
    clear();
    element.classList.add(MARKED_CLASS);
    if (words) markWords(words);
    marked.current = {
      element,
      timers: [
        setTimeout(() => element.classList.remove(MARKED_CLASS), MARKED_MS),
        setTimeout(clear, WORDS_MARKED_MS),
      ],
    };
  };
}

/** Opens a long message folded short of the words; true when there was one to open. */
function unfold(body: Element, words: Range): boolean {
  if (words.getBoundingClientRect().top < body.getBoundingClientRect().bottom) return false;
  const toggle = document.querySelector<HTMLElement>(
    `[aria-controls="${CSS.escape(body.id)}"][aria-expanded="false"]`,
  );
  toggle?.click();
  return !!toggle;
}

/** Scrolls `list` until the words are in the middle of it. */
function scrollToWords(list: HTMLElement, words: Range, behavior: ScrollBehavior) {
  const { top, height } = words.getBoundingClientRect();
  const middle = list.getBoundingClientRect().top + list.clientHeight / 2;
  list.scrollBy({ top: top + height / 2 - middle, behavior });
}

/** The message this chat was opened on, while the list has yet to reach it. */
export function usePendingJump(chatId: string): string | undefined {
  return useChatStore(({ ui }) =>
    ui.jumpToMessage?.chatId === chatId ? ui.jumpToMessage.messageId : undefined,
  );
}

export function useJumpToMessage({
  messageId,
  messages,
  visibleMessages,
  loaded,
  listRef,
  scrollToEnd,
}: {
  messageId?: string;
  messages: Message[];
  visibleMessages: Message[];
  loaded: boolean;
  listRef: RefObject<HTMLElement>;
  scrollToEnd: () => void;
}) {
  const mark = useMark();
  const setUI = useChatStore((s) => s.setUI);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const latest = useRef({ mark, scrollToEnd, reducedMotion });
  latest.current = { mark, scrollToEnd, reducedMotion };

  const known = !!messageId && messages.some((message) => message.id === messageId);
  const shown = known && visibleMessages.some((message) => message.id === messageId);

  useEffect(() => {
    // Known but not shown yet: the window over the list is about to reach back to it.
    if (!messageId || !loaded || (known && !shown)) return;
    const frame = requestAnimationFrame(() => {
      const list = listRef.current;
      const target = list?.querySelector<HTMLElement>(`[data-mid="${CSS.escape(messageId)}"]`);
      const query = useChatStore.getState().ui.jumpToMessage?.words ?? '';
      setUI({ jumpToMessage: undefined });
      if (!list || !target) {
        // Gone (deleted, perhaps in another tab). A chat opened for the jump skipped
        // its usual scroll to the end, so it gets that now.
        latest.current.scrollToEnd();
        return;
      }
      const behavior = latest.current.reducedMotion ? 'auto' : 'smooth';
      const body = target.querySelector('[data-words]');
      // None when the match is in a file that came with the message.
      const words = body ? findWords(body, query) : undefined;
      latest.current.mark(target, words);
      if (!body || !words) target.scrollIntoView({ block: 'center', behavior });
      else if (!unfold(body, words)) scrollToWords(list, words, behavior);
      // Its new height is there to measure once the page has drawn it.
      else requestAnimationFrame(() => scrollToWords(list, words, behavior));
    });
    return () => cancelAnimationFrame(frame);
  }, [known, listRef, loaded, messageId, setUI, shown]);
}
