// Module: db
// Responsibility: The app's one database and the repository over it.

import { announceWrites } from '@/lib/db/announce';
import { createDexieDb } from '@/lib/db/dexie';
import { createRepository } from '@/lib/db/repository';
import { tabChannel } from '@/lib/sync/tabChannel';

export { MemoryChangedError, TutorLogConflictError } from '@/lib/db/repository';

/** @internal Tests read tables the repository has no word for. */
export const db = createDexieDb();

// Every write is announced to the other tabs once it has landed.
export const repository = announceWrites(createRepository(db), tabChannel.post);
