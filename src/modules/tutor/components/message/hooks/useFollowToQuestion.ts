import { useCallback, useRef } from 'react';
import { refocusIfDropped } from '@/lib/ui/focus';

/**
 * Going on to the next question takes away what was pressed to get there, and focus with it.
 * After `follow`, the next question to be drawn takes focus (and is read out); a learner who
 * has moved on to something else is left there.
 */
export function useFollowToQuestion() {
  const following = useRef(false);
  const follow = useCallback(() => {
    following.current = true;
  }, []);
  const questionRef = useCallback((question: HTMLElement | null) => {
    if (!question || !following.current) return;
    following.current = false;
    refocusIfDropped(() => question);
  }, []);
  return { follow, questionRef };
}
