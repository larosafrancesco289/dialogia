import { useMemo, useState } from 'react';

const PAGE_SIZE = 150;

/**
 * The end of a long list, with more of its start on request. `includeIndex` reaches
 * back far enough to show that item (one jumped to from search). Opening another list
 * (`resetKey`) starts from its end again.
 */
export function useMessageWindow<T>(items: T[], resetKey: string, includeIndex?: number) {
  const [asked, setAsked] = useState({ key: resetKey, count: PAGE_SIZE });
  const needed = includeIndex === undefined ? 0 : items.length - includeIndex;
  const count = Math.max(asked.key === resetKey ? asked.count : PAGE_SIZE, needed);
  // Kept once reached: the jump is over a moment later, and the message must stay.
  if (asked.key !== resetKey || count > asked.count) setAsked({ key: resetKey, count });
  const hiddenCount = Math.max(0, items.length - count);
  return {
    visibleItems: useMemo(() => items.slice(hiddenCount), [items, hiddenCount]),
    hiddenCount,
    showMore: () => setAsked({ key: resetKey, count: count + PAGE_SIZE }),
  };
}
