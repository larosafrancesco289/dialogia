// Module: db/repository
// Responsibility: Every read and write of the `dialogia` database. Nothing else touches
// its tables, so a rule kept here (rows are sanitized both ways, a log position holds one
// event) holds everywhere.

import type { DialogiaDB } from '@/lib/db/dexie';
import type { BackupData } from '@/lib/db/backup';
import {
  sanitizeConsolidationPass,
  sanitizeMemoryFolder,
  sanitizeMemoryNote,
  sanitizeMessageRecord,
  sanitizeTutorEventRecord,
} from '@/lib/db/sanitize';
import { sortMessages } from '@/lib/messages/ordering';
import { matchMessage, tokenizeQuery, type MessageSearchRecord } from '@/lib/messages/search';
import { usageRecordsOf, type UsageRecord } from '@/lib/messages/usage';
import { upgradeLegacyBaseSystem } from '@/lib/settings/baseSystem';
import type {
  Chat,
  ConsolidationPass,
  Folder,
  MemoryFolder,
  MemoryNote,
  Message,
  TutorEventRecord,
} from '@/lib/types';

/** Everything in long-term memory, forgotten notes included. */
export type MemorySnapshot = { folders: MemoryFolder[]; notes: MemoryNote[] };

/**
 * Rows to write and rows to delete, applied together. The last consolidation
 * travels with memory, so every tab hears of it with the rows it changed;
 * null puts it away.
 */
export type MemoryChange = {
  folders?: MemoryFolder[];
  notes?: MemoryNote[];
  deleteNoteIds?: string[];
  deleteFolderIds?: string[];
  pass?: ConsolidationPass | null;
  /**
   * Rows that must still be stored exactly so (an Undo's view of them), read in
   * the same transaction; otherwise nothing is written and it fails with
   * `MemoryChangedError`.
   */
  expect?: Partial<MemorySnapshot>;
};

export type RepositorySnapshot = {
  chats: Chat[];
  folders: Folder[];
  /** The open chat's messages only; the others load when they are opened. */
  messages: Record<string, Message[]>;
  /** Chat ids that have at least one saved message. */
  chatIdsWithMessages: string[];
  selectedChatId?: string;
};

/** A memory change refused because a row it expected had changed since (another tab, say). */
export class MemoryChangedError extends Error {
  constructor() {
    super('Memory changed since this change was planned.');
    this.name = 'MemoryChangedError';
  }
}

/**
 * An append met a row at one of its positions that is not the same event:
 * another tab wrote to the chat's log first. Nothing of the append was
 * written; the caller should reload the log and decide again.
 */
export class TutorLogConflictError extends Error {
  constructor(chatId: string, seq: number) {
    super(`Tutor log position ${seq} of chat ${chatId} is already taken`);
    this.name = 'TutorLogConflictError';
  }
}

/** Rows alike field by field, since one read back from the database is a new object. */
export function sameRow(a: object, b: object): boolean {
  const fields = (row: object) => Object.entries(row).filter(([, value]) => value !== undefined);
  const other = new Map(fields(b));
  const own = fields(a);
  return own.length === other.size && own.every(([key, value]) => other.get(key) === value);
}

/** Where the last consolidation is kept, so its Undo survives a reload. */
const PASS_KEY = 'memory:lastConsolidation';

/**
 * How many messages a scan of all of them reads at a time. A page is in memory whole, files
 * and all, so it stays small where there are files (a picture can be megabytes) and grows
 * where there are only words.
 */
const SCAN_PAGE = { withFiles: 25, most: 400 };

const present = <T>(value: T | undefined | null): value is T => value != null;

// Chats store their prompt text, so one still wearing an old built-in default
// picks up the current one on load; the next save writes it back.
const upgradeChatSystem = (chat: Chat): Chat => {
  const system = upgradeLegacyBaseSystem(chat.settings?.system);
  return system === chat.settings?.system
    ? chat
    : { ...chat, settings: { ...chat.settings, system } };
};

// Reads sanitize like saves do, so legacy rows (e.g. a deep-research answer
// folded into content) render correctly before their next rewrite.
const sanitized = (message: Message): Message => sanitizeMessageRecord(message).next;

/** A unique index refused a write; a bulk write says so of each row it refused. */
const isConstraintError = (error: unknown): boolean => {
  const { name, inner, failures } = (error ?? {}) as {
    name?: string;
    inner?: unknown;
    failures?: unknown[];
  };
  return (
    name === 'ConstraintError' ||
    (!!inner && isConstraintError(inner)) ||
    !!failures?.some(isConstraintError)
  );
};

export function createRepository(db: DialogiaDB) {
  const saveChat = async (chat: Chat): Promise<void> => {
    await db.chats.put(chat);
  };

  const saveMessage = async (message: Message): Promise<void> => {
    await db.messages.put(sanitized(message));
  };

  const saveMessages = async (messages: Message[]): Promise<void> => {
    if (messages.length) await db.messages.bulkPut(messages.map(sanitized));
  };

  const saveFolder = async (folder: Folder): Promise<void> => {
    await db.folders.put(folder);
  };

  const deleteFolder = (folderId: string): Promise<void> => db.folders.delete(folderId);

  const saveChatWithMessages = (chat: Chat, messages: Message[]): Promise<void> =>
    db.transaction('rw', db.chats, db.messages, async () => {
      await saveChat(chat);
      await saveMessages(messages);
    });

  const deleteChatAndMessages = (chatId: string): Promise<void> =>
    db.transaction('rw', db.chats, db.messages, db.tutorEvents, async () => {
      await db.chats.delete(chatId);
      await db.messages.where('chatId').equals(chatId).delete();
      await db.tutorEvents.where('chatId').equals(chatId).delete();
    });

  const loadMessagesForChat = async (chatId: string): Promise<Message[]> =>
    sortMessages(await db.messages.where('chatId').equals(chatId).toArray()).map(sanitized);

  // Rows by id, for a tab taking in another tab's writes. A row that is
  // missing has been deleted, and is left out.
  const loadChats = async (ids: string[]): Promise<Chat[]> =>
    (await db.chats.bulkGet(ids)).filter(present).map(upgradeChatSystem);

  const loadFolders = async (ids: string[]): Promise<Folder[]> =>
    (await db.folders.bulkGet(ids)).filter(present);

  const loadMessages = async (ids: string[]): Promise<Message[]> =>
    (await db.messages.bulkGet(ids)).filter(present).map(sanitized);

  const getChatWithMessages = async (
    chatId: string,
  ): Promise<{ chat?: Chat; messages: Message[] }> => {
    const [[chat], messages] = await Promise.all([
      loadChats([chatId]),
      loadMessagesForChat(chatId),
    ]);
    return { chat, messages };
  };

  /**
   * What the first screen needs: every chat's row, but only the open chat's
   * messages, so opening the app does not cost more with every chat saved.
   */
  const loadRepositorySnapshot = async (selectedChatId?: string): Promise<RepositorySnapshot> => {
    const [chats, folders, keys] = await Promise.all([
      db.chats.toArray(),
      db.folders.toArray(),
      db.messages.orderBy('chatId').uniqueKeys(),
    ]);
    const chatIdsWithMessages = keys.map(String);
    const openChatId = selectedChatId || chats[0]?.id;
    return {
      chats: chats.map(upgradeChatSystem),
      folders,
      messages:
        openChatId && chatIdsWithMessages.includes(openChatId)
          ? { [openChatId]: await loadMessagesForChat(openChatId) }
          : {},
      chatIdsWithMessages,
      selectedChatId: openChatId,
    };
  };

  /**
   * Shows `visit` every saved message, a page at a time. Each page is a short read of
   * its own, so a reply being written meanwhile is saved between two of them instead of
   * waiting for the whole history. Resolves false when `cancelled` ended it early.
   */
  const scanMessages = async (
    visit: (message: Message) => void,
    cancelled: () => boolean = () => false,
  ): Promise<boolean> => {
    let after = '';
    let size = SCAN_PAGE.withFiles;
    for (;;) {
      const page = await db.messages.where(':id').above(after).limit(size).toArray();
      if (cancelled()) return false;
      page.forEach(visit);
      if (page.length < size) return true;
      after = page[page.length - 1].id;
      size = page.some((message) => message.attachments?.length)
        ? SCAN_PAGE.withFiles
        : Math.min(size * 2, SCAN_PAGE.most);
    }
  };

  /** Saved messages holding every word of `query`, newest first; none once cancelled. */
  const searchMessages = async (
    query: string,
    opts: { limit?: number; isCancelled?: () => boolean } = {},
  ): Promise<MessageSearchRecord[]> => {
    const terms = tokenizeQuery(query);
    if (!terms.length) return [];
    const hits: MessageSearchRecord[] = [];
    const finished = await scanMessages((message) => {
      const hit = matchMessage(message, terms);
      if (hit) hits.push(hit);
    }, opts.isCancelled);
    if (!finished) return [];
    return hits.sort((a, b) => b.createdAt - a.createdAt).slice(0, opts.limit ?? 80);
  };

  /** What every saved reply spent, without keeping any of their words in memory. */
  const loadUsageRecords = async (): Promise<UsageRecord[]> => {
    const records: UsageRecord[] = [];
    await scanMessages((message) => records.push(...usageRecordsOf(message)));
    return records;
  };

  /** A chat's tutor events in log order; rows with a malformed envelope are skipped. */
  const loadTutorEvents = async (chatId: string): Promise<TutorEventRecord[]> =>
    (await db.tutorEvents.where('chatId').equals(chatId).toArray())
      .map(sanitizeTutorEventRecord)
      .filter(present)
      .sort((a, b) => a.seq - b.seq);

  /**
   * Appends to a chat's log. Events are immutable, so a repeated id is a
   * no-op rewrite; a position already holding a different event rejects the
   * whole append with `TutorLogConflictError` and writes nothing.
   */
  const appendTutorEvents = async (events: TutorEventRecord[]): Promise<void> => {
    if (!events.length) return;
    try {
      await db.transaction('rw', db.tutorEvents, async () => {
        // Every position is checked before anything is written.
        for (const { id, chatId, seq } of events) {
          const existing = await db.tutorEvents.get({ chatId, seq });
          if (existing && existing.id !== id) throw new TutorLogConflictError(chatId, seq);
        }
        await db.tutorEvents.bulkPut(events);
      });
    } catch (error) {
      // The unique [chatId+seq] index is the backstop for the check above.
      const [first] = events;
      if (isConstraintError(error)) throw new TutorLogConflictError(first.chatId, first.seq);
      throw error;
    }
  };

  /**
   * Writes a chat's first events only if its log is still empty, in one
   * transaction, so two tabs importing the same chat cannot both write.
   * Resolves false (writing nothing) when the log already had events.
   */
  const seedTutorEvents = (chatId: string, events: TutorEventRecord[]): Promise<boolean> =>
    db.transaction('rw', db.tutorEvents, async () => {
      if (await db.tutorEvents.where('chatId').equals(chatId).count()) return false;
      await db.tutorEvents.bulkPut(events);
      return true;
    });

  /** Deletes a chat's log alone (the chat itself is already gone). */
  const deleteTutorEvents = async (chatId: string): Promise<void> => {
    await db.tutorEvents.where('chatId').equals(chatId).delete();
  };

  /** All of memory and the last consolidation; rows whose shape cannot be trusted are skipped. */
  const loadMemory = async (): Promise<MemorySnapshot & { pass?: ConsolidationPass }> => {
    const [folders, notes, pass] = await Promise.all([
      db.memoryFolders.toArray(),
      db.memoryNotes.toArray(),
      db.kv.get(PASS_KEY),
    ]);
    return {
      folders: folders.map(sanitizeMemoryFolder).filter(present),
      notes: notes.map(sanitizeMemoryNote).filter(present),
      pass: sanitizeConsolidationPass(pass?.value),
    };
  };

  /**
   * Writes memory rows, deletes rows by id, and keeps the last consolidation, in
   * one transaction, after checking the rows the change expects.
   */
  const writeMemory = (change: MemoryChange): Promise<void> =>
    db.transaction('rw', db.memoryFolders, db.memoryNotes, db.kv, async () => {
      for (const row of change.expect?.folders ?? []) {
        const stored = sanitizeMemoryFolder(await db.memoryFolders.get(row.id));
        if (!stored || !sameRow(stored, row)) throw new MemoryChangedError();
      }
      for (const row of change.expect?.notes ?? []) {
        const stored = sanitizeMemoryNote(await db.memoryNotes.get(row.id));
        if (!stored || !sameRow(stored, row)) throw new MemoryChangedError();
      }
      await db.memoryFolders.bulkPut(change.folders ?? []);
      await db.memoryNotes.bulkPut(change.notes ?? []);
      await db.memoryNotes.bulkDelete(change.deleteNoteIds ?? []);
      await db.memoryFolders.bulkDelete(change.deleteFolderIds ?? []);
      if (change.pass) await db.kv.put({ key: PASS_KEY, value: change.pass });
      else if (change.pass === null) await db.kv.delete(PASS_KEY);
    });

  /** A small value kept under a name, for what has no table of its own. */
  const readValue = async (key: string): Promise<unknown> => (await db.kv.get(key))?.value;

  const writeValue = async (key: string, value: unknown): Promise<void> => {
    await db.kv.put({ key, value });
  };

  const exportAll = async () => (await import('@/lib/db/backup')).exportAll(db);

  const importAll = async (data: BackupData) =>
    (await import('@/lib/db/backup')).importAll(db, data);

  return {
    saveChat,
    saveMessage,
    saveMessages,
    saveFolder,
    deleteFolder,
    saveChatWithMessages,
    deleteChatAndMessages,
    getChatWithMessages,
    loadRepositorySnapshot,
    loadMessagesForChat,
    loadChats,
    loadFolders,
    loadMessages,
    searchMessages,
    loadUsageRecords,
    loadTutorEvents,
    appendTutorEvents,
    seedTutorEvents,
    deleteTutorEvents,
    loadMemory,
    writeMemory,
    readValue,
    writeValue,
    exportAll,
    importAll,
  };
}

export type Repository = ReturnType<typeof createRepository>;
