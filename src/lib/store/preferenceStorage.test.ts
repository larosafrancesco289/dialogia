import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPreferenceStorage } from '@/lib/store/preferenceStorage';

type Prefs = { theme: string };
const saved = new Map<string, string>();
let writes = 0;
const original = globalThis.localStorage;

beforeEach(() => {
  saved.clear();
  writes = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (name: string) => saved.get(name) ?? null,
      setItem: (name: string, value: string) => {
        writes += 1;
        saved.set(name, value);
      },
      removeItem: (name: string) => saved.delete(name),
    },
  });
});
afterEach(() =>
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: original }),
);

test('preferences are written when one changes, not each time the store updates', () => {
  const storage = createPreferenceStorage<Prefs>();
  const light = { theme: 'light' };
  storage.setItem('prefs', { state: light, version: 1 });
  storage.setItem('prefs', { state: light, version: 1 });
  storage.setItem('prefs', { state: { theme: 'light' }, version: 1 });
  assert.equal(writes, 1);
  storage.setItem('prefs', { state: { theme: 'dark' }, version: 1 });
  assert.equal(writes, 2);
  assert.match(saved.get('prefs')!, /dark/);
});

test('what was loaded is not written straight back', () => {
  saved.set('prefs', JSON.stringify({ state: { theme: 'dark' }, version: 1 }));
  const storage = createPreferenceStorage<Prefs>();
  const loaded = storage.getItem('prefs') as { state: Prefs; version: number };
  storage.setItem('prefs', loaded);
  assert.equal(writes, 0);
});

test('taking in another tab’s change writes nothing, and changing it back does', () => {
  const storage = createPreferenceStorage<Prefs>();
  storage.setItem('prefs', { state: { theme: 'light' }, version: 1 });
  storage.adopting(() => storage.setItem('prefs', { state: { theme: 'dark' }, version: 1 }));
  assert.equal(writes, 1, 'adopted, not echoed');
  storage.setItem('prefs', { state: { theme: 'light' }, version: 1 });
  assert.equal(writes, 2, 'this tab’s own change is saved over the adopted one');
});

test('a write the browser refuses is tried again with the next update', () => {
  const storage = createPreferenceStorage<Prefs>();
  const setItem = localStorage.setItem;
  localStorage.setItem = () => {
    throw new Error('quota');
  };
  assert.throws(() => storage.setItem('prefs', { state: { theme: 'dark' }, version: 1 }));
  localStorage.setItem = setItem;
  storage.setItem('prefs', { state: { theme: 'dark' }, version: 1 });
  assert.equal(writes, 1);
});
