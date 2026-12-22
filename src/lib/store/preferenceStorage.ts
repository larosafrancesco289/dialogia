// Module: store/preferenceStorage
// Responsibility: Save preferences to localStorage when one changed, and only then. The
// store asks on every update, thirty times a second while a reply arrives.

import type { PersistStorage, StorageValue } from 'zustand/middleware';

export type PreferenceStorage<S> = PersistStorage<S> & {
  /**
   * Runs an update that takes in what another tab saved. It counts as saved already:
   * written back, two tabs would echo each other forever.
   */
  adopting: (update: () => void) => void;
};

export function createPreferenceStorage<S>(): PreferenceStorage<S> {
  // What is saved, as far as this tab is concerned: the same state object means
  // nothing to do, and the same text means nothing to write.
  let savedState: S | undefined;
  let savedText: string | undefined;
  let isAdopting = false;

  return {
    getItem(name) {
      const text = localStorage.getItem(name);
      savedText = text ?? undefined;
      return text ? (JSON.parse(text) as StorageValue<S>) : null;
    },
    setItem(name, value) {
      if (value.state === savedState) return;
      const text = JSON.stringify(value);
      if (text !== savedText && !isAdopting) localStorage.setItem(name, text);
      savedState = value.state;
      savedText = text;
    },
    removeItem(name) {
      localStorage.removeItem(name);
      savedState = undefined;
      savedText = undefined;
    },
    adopting(update) {
      isAdopting = true;
      try {
        update();
      } finally {
        isAdopting = false;
      }
    },
  };
}
