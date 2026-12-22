import { useCallback, useRef, useState } from 'react';

/** More than a tall screen shows. */
const FIRST = 60;
const STEP = 120;
/** How far below the fold the next rows are drawn, so scrolling never meets the end. */
const AHEAD_PX = 800;

/**
 * The start of a long list, growing as its end is scrolled near: years of chats cost
 * nothing until someone goes looking for them. `include` is an index always reached
 * (the open chat). Put `endRef` on an element after the last row.
 */
export function useGrowingList<T>(items: T[], include = -1) {
  const [asked, setAsked] = useState(FIRST);
  const observer = useRef<IntersectionObserver>();
  const count = Math.max(asked, include + 1);
  // Made anew with each `count`, so the end is watched again from where it now stands;
  // it grows from what is shown, which `include` may have taken well past `asked`.
  const endRef = useCallback(
    (end: HTMLElement | null) => {
      observer.current?.disconnect();
      if (!end) return;
      observer.current = new IntersectionObserver(
        ([entry]) => entry.isIntersecting && setAsked(count + STEP),
        { root: end.closest('.scroll-area'), rootMargin: `0px 0px ${AHEAD_PX}px 0px` },
      );
      observer.current.observe(end);
    },
    [count],
  );
  return { shown: items.slice(0, count), hasMore: items.length > count, endRef };
}
