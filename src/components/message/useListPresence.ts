// Module: message/useListPresence
// Responsibility: The small courtesies of a live list: which messages arrived while it
// was open, what a screen reader hears when a reply ends, and the last message staying
// in view as a phone's keyboard rises.

import { useEffect, useRef, useState, type RefObject } from 'react';
import { useChatStore } from '@/lib/store';
import type { Message } from '@/lib/types';
import { replyOutcomeAnnouncement } from '@/lib/ui/replyEnding';

const JUST_WRITTEN_MS = 1500;
const ANNOUNCED_MS = 2000;
const KEYBOARD_SETTLE_MS = 100;

/**
 * Tells a message that arrived while the chat was open, which moves into place, from
 * history, which appears still. Keyed by the load as well, so a chat read from disk
 * after it opened counts what it read as history. A message written a moment ago is
 * never history: the first one of a new chat mounts with its list, coming over from
 * the welcome page.
 */
export function useArrivals(chatId: string, loaded: boolean, messages: Message[]) {
  const history = useRef<{ key: string; ids: Set<string> }>();
  const key = `${chatId}:${loaded}`;
  if (history.current?.key !== key) {
    const before = Date.now() - JUST_WRITTEN_MS;
    const old = messages.filter((message) => message.createdAt < before);
    history.current = { key, ids: new Set(old.map((message) => message.id)) };
  }
  const { ids } = history.current;
  return (messageId: string) => !ids.has(messageId);
}

/**
 * What to say when a reply ends. The waiting mark covers the start, but nothing else
 * tells a screen reader that the reply has finished, or how.
 */
export function useReplyAnnouncement(busy: boolean, last?: Message): string {
  const [said, setSaid] = useState('');
  const wasBusy = useRef(busy);
  const outcome = useRef('');
  outcome.current = replyOutcomeAnnouncement(last?.role === 'assistant' ? last : undefined);
  useEffect(() => {
    const ended = wasBusy.current && !busy;
    wasBusy.current = busy;
    if (!ended) return;
    setSaid(outcome.current);
    const timer = setTimeout(() => setSaid(''), ANNOUNCED_MS);
    return () => clearTimeout(timer);
  }, [busy]);
  return said;
}

/** On a phone, writing starts by raising the keyboard over the list's end. */
export function useEndAboveKeyboard(listRef: RefObject<HTMLElement>, enabled: boolean) {
  const composerFocused = useChatStore((s) => s.ui.mobile.composerFocused);
  const allowed = useRef(enabled);
  allowed.current = enabled;
  useEffect(() => {
    if (!composerFocused || !allowed.current) return;
    const timer = setTimeout(() => {
      [...(listRef.current?.querySelectorAll('[data-mid]') ?? [])]
        .at(-1)
        ?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    }, KEYBOARD_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [composerFocused, listRef]);
}
