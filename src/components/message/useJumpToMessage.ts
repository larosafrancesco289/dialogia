// Module: message/useJumpToMessage
// Responsibility: Bring a message picked in quick search into view, and mark it for a
// moment, once its chat's messages have loaded and it is on the page.

import { useEffect, useRef, type RefObject } from 'react';
import { useMediaQuery } from '@/lib/hooks/useMediaQuery';
import { useChatStore } from '@/lib/store';
import type { Message } from '@/lib/types';

const MARKED_CLASS = 'is-jump-highlight';
const MARKED_MS = 1800;

/** Marks one element at a time, for a while, whatever re-renders meanwhile. */
function useMark() {
  const marked = useRef<{ element: HTMLElement; timer: ReturnType<typeof setTimeout> }>();
  const clear = () => {
    if (!marked.current) return;
    clearTimeout(marked.current.timer);
    marked.current.element.classList.remove(MARKED_CLASS);
    marked.current = undefined;
  };
  useEffect(() => clear, []);
  return (element: HTMLElement) => {
    clear();
    element.classList.add(MARKED_CLASS);
    marked.current = { element, timer: setTimeout(clear, MARKED_MS) };
  };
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
      const target = listRef.current?.querySelector<HTMLElement>(
        `[data-mid="${CSS.escape(messageId)}"]`,
      );
      setUI({ jumpToMessage: undefined });
      if (!target) {
        // Gone (deleted, perhaps in another tab). A chat opened for the jump skipped
        // its usual scroll to the end, so it gets that now.
        latest.current.scrollToEnd();
        return;
      }
      target.scrollIntoView({
        block: 'center',
        behavior: latest.current.reducedMotion ? 'auto' : 'smooth',
      });
      latest.current.mark(target);
    });
    return () => cancelAnimationFrame(frame);
  }, [known, listRef, loaded, messageId, setUI, shown]);
}
