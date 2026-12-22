// Module: db/backup
// Responsibility: The whole database as one value, out and in. What comes in is a file
// from outside: every row is checked, and a row that cannot be trusted is left out.
// Loaded when a backup is made or read, since the checks bring their schemas with them.

import type { DialogiaDB } from '@/lib/db/dexie';
import {
  sanitizeMemoryFolder,
  sanitizeMemoryNote,
  sanitizeMessageRecord,
  sanitizeTutorEventRecord,
} from '@/lib/db/sanitize';
import { DEFAULT_MODEL_ID, DEFAULT_TUTOR_MODEL_ID } from '@/lib/constants';
import { sortMessages } from '@/lib/messages/ordering';
import { resolveDynamicModelId } from '@/lib/models/dynamicDefaults';
import { ChatSchema, MessageSchema } from '@/lib/schemas/persisted';
import { migrateGenSettingsRecord } from '@/lib/settings/migrations';
import { normalizeChatSettings } from '@/lib/settings/normalize';
import type { Chat, Folder, Message, TutorEventRecord } from '@/lib/types';
import { isRecord } from '@/lib/utils/guards';

/** A backup as read from a file: a list per table, any of them missing or malformed. */
export type BackupData = {
  chats?: unknown;
  messages?: unknown;
  folders?: unknown;
  tutorEvents?: unknown;
  memoryFolders?: unknown;
  memoryNotes?: unknown;
};

const rows = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const present = <T>(value: T | undefined | null): value is T => value != null;

export async function exportAll(db: DialogiaDB) {
  const [chats, messages, folders, tutorEvents, memoryFolders, memoryNotes] = await Promise.all([
    db.chats.toArray(),
    db.messages.toArray(),
    db.folders.toArray(),
    db.tutorEvents.toArray(),
    db.memoryFolders.toArray(),
    db.memoryNotes.toArray(),
  ]);
  // A log whose chat is gone (a write that raced its deletion) is not exported.
  const chatIds = new Set(chats.map((chat) => chat.id));
  return {
    chats,
    messages: sortMessages(messages),
    folders,
    tutorEvents: tutorEvents
      .filter((event) => chatIds.has(event.chatId))
      .sort((a, b) => a.chatId.localeCompare(b.chatId) || a.seq - b.seq),
    memoryFolders,
    memoryNotes,
  };
}

function readChat(entry: unknown): Chat | undefined {
  if (!isRecord(entry)) return undefined;
  const settings = normalizeChatSettings(entry.settings, {
    fallbackModelId: resolveDynamicModelId(DEFAULT_MODEL_ID, []),
    fallbackTutorModelId: resolveDynamicModelId(DEFAULT_TUTOR_MODEL_ID, []),
  });
  return ChatSchema.safeParse({ ...entry, settings }).data;
}

function readMessage(entry: unknown): Message | undefined {
  if (!isRecord(entry)) return undefined;
  const record =
    'genSettings' in entry
      ? { ...entry, genSettings: migrateGenSettingsRecord(entry.genSettings).next }
      : entry;
  const parsed = MessageSchema.safeParse(record);
  return parsed.success ? sanitizeMessageRecord(parsed.data).next : undefined;
}

function readFolder(entry: unknown): Folder | undefined {
  return isRecord(entry) &&
    typeof entry.id === 'string' &&
    typeof entry.name === 'string' &&
    typeof entry.createdAt === 'number' &&
    typeof entry.updatedAt === 'number'
    ? (entry as Folder)
    : undefined;
}

/** A log position holds one event, and an id names one: of two alike, the first stays. */
function readTutorEvents(value: unknown, chatIds: Set<string>): TutorEventRecord[] {
  const taken = new Set<string>();
  return rows(value)
    .map(sanitizeTutorEventRecord)
    .filter(present)
    .filter((event) => {
      const id = `id\u0000${event.id}`;
      const position = `${event.chatId}\u0000${event.seq}`;
      if (!chatIds.has(event.chatId) || taken.has(id) || taken.has(position)) return false;
      taken.add(id).add(position);
      return true;
    });
}

/**
 * Merges a backup in by id: a row in both takes the backup's words. Resolves with how
 * many chats were read and how many were not, so the person hears which it was.
 */
export async function importAll(db: DialogiaDB, data: BackupData) {
  const chats = rows(data?.chats).map(readChat).filter(present);
  const chatIds = new Set(chats.map((chat) => chat.id));
  const messages = rows(data?.messages)
    .map(readMessage)
    .filter(present)
    .filter((message) => chatIds.has(message.chatId));
  const folders = rows(data?.folders).map(readFolder).filter(present);
  const tutorEvents = readTutorEvents(data?.tutorEvents, chatIds);
  const memoryFolders = rows(data?.memoryFolders).map(sanitizeMemoryFolder).filter(present);
  const memoryNotes = rows(data?.memoryNotes).map(sanitizeMemoryNote).filter(present);

  const tables = [
    db.chats,
    db.messages,
    db.folders,
    db.tutorEvents,
    db.memoryFolders,
    db.memoryNotes,
  ];
  await db.transaction('rw', tables, async () => {
    await db.chats.bulkPut(chats);
    await db.messages.bulkPut(messages);
    await db.folders.bulkPut(folders);
    // A chat's log is one sequence: an imported log replaces the local one rather
    // than interleaving two sets of positions.
    const logs = [...new Set(tutorEvents.map((event) => event.chatId))];
    await db.tutorEvents.where('chatId').anyOf(logs).delete();
    await db.tutorEvents.bulkPut(tutorEvents);
    await db.memoryFolders.bulkPut(memoryFolders);
    await db.memoryNotes.bulkPut(memoryNotes);
  });
  return { chats: chats.length, skippedChats: rows(data?.chats).length - chats.length };
}
