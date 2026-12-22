// Module: composer/drafts
// Responsibility: What is written and attached but not sent, per chat. It outlives any one
// composer (an empty chat mounts the welcome page's own). The words outlive a reload of the
// tab too: sessionStorage keeps them to the tab, since a draft is not a preference. Files
// do not, being too big for it.

import { useCallback, useSyncExternalStore } from 'react';
import type { DraftAttachment } from '@/lib/types';

export type Draft = { text: string; attachments: DraftAttachment[] };

/** The welcome page's draft, written before there is a chat to hold it. */
export const NO_CHAT = '__welcome__';

const STORAGE_KEY = 'dialogia:drafts';
const EMPTY: Draft = { text: '', attachments: [] };

const listeners = new Set<() => void>();
let drafts: Map<string, Draft> | undefined;

function readSaved(): Map<string, Draft> {
  const saved = new Map<string, Draft>();
  try {
    const texts: unknown = JSON.parse(globalThis.sessionStorage?.getItem(STORAGE_KEY) ?? '{}');
    for (const [scope, text] of Object.entries(texts ?? {})) {
      if (typeof text === 'string' && text) saved.set(scope, { ...EMPTY, text });
    }
  } catch {
    // Storage blocked or corrupt: drafts live in memory only.
  }
  return saved;
}

const all = () => (drafts ??= readSaved());

export const readDraft = (scope: string): Draft => all().get(scope) ?? EMPTY;

export const hasDraft = (scope: string): boolean => all().has(scope);

export function writeDraft(scope: string, change: Partial<Draft>): void {
  const before = readDraft(scope);
  const next = { ...before, ...change };
  if (next.text || next.attachments.length) all().set(scope, next);
  else all().delete(scope);
  listeners.forEach((listener) => listener());
  if (next.text === before.text) return;
  try {
    const texts = [...all()].flatMap(([key, { text }]) => (text ? [[key, text]] : []));
    globalThis.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(texts)));
  } catch {
    // As above.
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** A chat's draft, live: whatever writes it, the composer showing that chat follows. */
export function useDraft(scope: string): [Draft, (change: Partial<Draft>) => void] {
  const draft = useSyncExternalStore(subscribe, () => readDraft(scope));
  const change = useCallback((next: Partial<Draft>) => writeDraft(scope, next), [scope]);
  return [draft, change];
}
