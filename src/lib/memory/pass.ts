// Module: memory/pass
// Responsibility: What the store keeps to about a consolidation pass once it is made: is
// memory still what it was planned from, and how to take it back. Planning one is
// `memory/consolidate`, which loads when it is asked for.

import { sameRow, type MemoryChange, type MemorySnapshot } from '@/lib/db/repository';
import { returningFolder } from '@/lib/memory/notebook';
import type { ConsolidationPass } from '@/lib/types';

export type PassUndo = NonNullable<ConsolidationPass['undo']>;

/** The code a pass fails with when the model's answer is no plan the app can read. */
export const UNREADABLE_PLAN = 'unreadable_plan';

const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((row) => [row.id, row]));

/** Whether two copies of memory hold the same rows. */
export function sameMemory(a: MemorySnapshot, b: MemorySnapshot): boolean {
  const same = <T extends { id: string }>(mine: T[], theirs: T[]) => {
    const other = byId(theirs);
    return (
      mine.length === theirs.length &&
      mine.every((row) => other.has(row.id) && sameRow(row, other.get(row.id)!))
    );
  };
  return same(a.folders, b.folders) && same(a.notes, b.notes);
}

/**
 * The change that takes a pass back without losing anything newer: a row goes
 * back only while it is exactly as the pass left it, and one changed since is
 * left alone and counted as skipped. Notes written after the pass are never
 * touched. Folders the pass removed come back; folders it made go only when
 * nothing is left in them.
 */
export function undoPass(
  current: MemorySnapshot,
  undo: PassUndo,
): { change: MemoryChange; skipped: number } {
  const nowFolders = byId(current.folders);
  const nowNotes = byId(current.notes);
  const wasFolders = byId(undo.before.folders);
  const wasNotes = byId(undo.before.notes);
  let skipped = 0;
  const asLeft = <T extends { id: string }>(row: T, rows: Map<string, T>) => {
    const now = rows.get(row.id);
    if (now && sameRow(now, row)) return true;
    skipped += 1;
    return false;
  };

  const left = undo.after.folders.filter((folder) => asLeft(folder, nowFolders));
  const folders = [
    ...left.filter((folder) => wasFolders.has(folder.id)).map((f) => wasFolders.get(f.id)!),
    ...undo.after.deleteFolderIds
      .filter((id) => wasFolders.has(id) && !nowFolders.has(id))
      .map((id) => wasFolders.get(id)!),
  ];
  // A note goes back to its folder, or to About you when that folder has gone since.
  const standing = [...current.folders, ...folders];
  const leftNotes = undo.after.notes.filter(
    (note) => wasNotes.has(note.id) && asLeft(note, nowNotes),
  );
  const notes = leftNotes
    .map((note) => wasNotes.get(note.id)!)
    .map((note) => ({ ...note, folderId: returningFolder(standing, note.folderId) }));

  // The newest first, so a folder the pass made inside another goes before it.
  const returning = byId(notes);
  const liveNotes = current.notes.map((note) => returning.get(note.id) ?? note);
  const deleteFolderIds: string[] = [];
  for (const made of left.filter((folder) => !wasFolders.has(folder.id)).reverse()) {
    const inUse =
      liveNotes.some((note) => note.folderId === made.id) ||
      current.folders.some((f) => f.parentId === made.id && !deleteFolderIds.includes(f.id));
    if (!inUse) deleteFolderIds.push(made.id);
  }
  // What was found as the pass left it is checked again as it is written.
  const expect = { folders: left, notes: leftNotes };
  return { change: { folders, notes, deleteFolderIds, expect }, skipped };
}
