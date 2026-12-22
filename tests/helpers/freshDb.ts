import { createDexieDb } from '@/lib/db/dexie';

let made = 0;

/** An empty database of its own, on the IndexedDB the test runner provides. */
export const freshDb = () => createDexieDb(`test-${process.pid}-${(made += 1)}`);
