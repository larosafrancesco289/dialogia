// Module: markdown/codeWrap
// Responsibility: Whether code wraps, one choice for every block in every tab.

import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'dialogia:code-wrap';
const listeners = new Set<() => void>();

function readSaved(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true; // Storage blocked: the default.
  }
}

let wraps: boolean | undefined;
const current = () => (wraps ??= readSaved());

const publish = (next: boolean) => {
  wraps = next;
  listeners.forEach((listener) => listener());
};

const onOtherTab = (event: StorageEvent) => {
  if (event.key === STORAGE_KEY) publish(event.newValue !== 'off');
};

function subscribe(listener: () => void) {
  if (!listeners.size) window.addEventListener('storage', onOtherTab);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener('storage', onOtherTab);
  };
}

export const useCodeWrap = (): boolean => useSyncExternalStore(subscribe, current, () => true);

export function toggleCodeWrap() {
  const next = !current();
  try {
    localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off');
  } catch {
    // Storage blocked: the choice holds for this page.
  }
  publish(next);
}
