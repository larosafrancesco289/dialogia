import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFolderTreeIndex, searchFolder } from '@/lib/ui/sidebar/folderTree';
import type { Folder } from '@/lib/types';
import { makeChat } from '../../../../tests/helpers/makeChat';

const folder = (id: string, name: string, parentId?: string): Folder => ({
  id,
  name,
  parentId,
  createdAt: 1,
  updatedAt: 1,
  isExpanded: false,
});
const chat = (id: string, title: string, folderId?: string) => makeChat({ id, title, folderId });

const work = folder('work', 'Work');
const taxes = folder('taxes', 'Taxes', 'work');
const tree = buildFolderTreeIndex(
  [work, taxes, folder('home', 'Home')],
  [
    chat('loose', 'Bread recipe'),
    chat('invoice', 'Invoice for March', 'taxes'),
    chat('standup', 'Standup notes', 'work'),
    chat('garden', 'Garden plan', 'home'),
  ],
);
const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

test('without a search everything at a level shows', () => {
  const top = searchFolder(tree, '');
  assert.deepEqual(ids(top.folders), ['home', 'work']);
  assert.deepEqual(ids(top.chats), ['loose']);
});

test('a folder counts as found when a chat deep inside it matches', () => {
  const top = searchFolder(tree, 'invoice');
  assert.deepEqual(ids(top.folders), ['work']);
  assert.deepEqual(ids(top.chats), []);
  const inWork = searchFolder(tree, 'invoice', work);
  assert.deepEqual(ids(inWork.folders), ['taxes']);
  assert.deepEqual(ids(inWork.chats), [], 'the rest of the folder is hidden');
  assert.deepEqual(ids(searchFolder(tree, 'invoice', taxes).chats), ['invoice']);
});

test('a folder found by its own name shows all it holds, and searches no further', () => {
  const inWork = searchFolder(tree, 'work', work);
  assert.deepEqual(ids(inWork.chats), ['standup']);
  assert.deepEqual(ids(inWork.folders), ['taxes']);
  assert.equal(inWork.search, '');
});
