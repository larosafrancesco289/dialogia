// Module: upgrade/run
// Responsibility: What someone who already uses Dialogia goes through when a release lands:
// the live build with a history in it, the new build put in its place, and the way back.
//
//   bun run upgrade                  this checkout's build, from what `release` points at
//   bun run upgrade -- --from REF    from another commit
//
// The live build is made from its own commit, in the system's temporary folder, once. Both
// are served from one address with the service worker on, as they are to a returning visitor.

import { chromium, expect, webkit, type BrowserType, type Page } from '@playwright/test';
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { MEMORY_ABOUT_FOLDER_ID } from '@/lib/types/memory';
import { serveBuild, serveModel } from '../bench/servers';
import { chatId, seedUser } from '../bench/seed';

const HISTORY = { chats: 60, messagesPerChat: 12, chatsWithImages: 4, imageBytes: 50_000 };
const KEY = 'a-key-kept-across-releases';

/** What a person would miss, by table. Any other field is the app's own to change. */
const KEPT: Record<string, string[]> = {
  chats: ['title', 'folderId', 'createdAt'],
  messages: ['chatId', 'role', 'content', 'attachments', 'createdAt'],
  folders: ['name', 'parentId'],
  memoryFolders: ['name'],
  memoryNotes: ['text', 'folderId'],
  tutorEvents: ['chatId', 'seq', 'type'],
};
const PREFERENCES = ['customEndpoints', 'favoriteModelIds'];

type Row = Record<string, unknown>;
type Saved = { version: number; tables: Record<string, Row[]>; preferences: Row };

function buildOf(ref: string): { sha: string; dist: string } {
  const sha = execFileSync('git', ['rev-parse', '--short=12', `${ref}^{commit}`], {
    encoding: 'utf8',
  }).trim();
  const root = join(tmpdir(), 'dialogia-upgrade', sha);
  const dist = join(root, 'dist');
  if (!existsSync(join(dist, 'sw.js'))) {
    mkdirSync(root, { recursive: true });
    execSync(`git archive ${sha} | tar -x -C "${root}"`);
    execSync('bun install --frozen-lockfile && bunx vite build', { cwd: root, stdio: 'pipe' });
  }
  return { sha, dist };
}

const build = (page: Page) =>
  page.evaluate(() => document.querySelector('script[type="module"][src]')?.getAttribute('src'));

/** Reloads until the other build is the one running, as a visitor would by coming back. */
async function reloadInto(page: Page, leaving: string | null | undefined): Promise<number> {
  for (let reloads = 1; reloads <= 4; reloads += 1) {
    await page.reload();
    if ((await build(page)) !== leaving) return reloads;
    await page.waitForTimeout(1500);
  }
  throw new Error('Still on the old build after four reloads');
}

/** The rest of a long-time user, beside the chats: a folder, a note, a lesson, a key. */
const seedTheRest = (page: Page) =>
  page.evaluate(
    async ({ key, filed, about }) => {
      const open = (name: string) =>
        new Promise<IDBDatabase>((done, fail) => {
          const request = indexedDB.open(name);
          request.onsuccess = () => done(request.result);
          request.onerror = () => fail(request.error);
        });
      const put = (db: IDBDatabase, rows: Record<string, object[]>) =>
        new Promise<void>((done, fail) => {
          const tx = db.transaction(Object.keys(rows), 'readwrite');
          for (const [table, list] of Object.entries(rows))
            for (const row of list) tx.objectStore(table).put(row);
          tx.oncomplete = () => done();
          tx.onerror = () => fail(tx.error);
        });
      const at = Date.now() - 86_400_000;
      const dates = { createdAt: at, updatedAt: at };
      const chats = await open('dialogia');
      const chat = await new Promise<object>((done) => {
        const request = chats.transaction('chats').objectStore('chats').get(filed);
        request.onsuccess = () => done(request.result);
      });
      await put(chats, {
        folders: [{ id: 'folder-1', name: 'Harbour notes', isExpanded: true, ...dates }],
        chats: [{ ...chat, folderId: 'folder-1' }],
        memoryNotes: [
          { id: 'note-1', folderId: about, text: 'Lives by the sea', author: 'user', ...dates },
        ],
        tutorEvents: [
          {
            id: 'e1',
            chatId: filed,
            seq: 1,
            at,
            by: 'learner',
            type: 'topic_started',
            nodeId: 'n1',
          },
        ],
      });
      chats.close();
      const { state } = JSON.parse(localStorage.getItem('dialogia-ui') ?? '{}');
      const keys = await open('dialogia-keys');
      const ref = `endpoint:${state.customEndpoints[0].id}`;
      await put(keys, { keys: [{ ref, value: key, updatedAt: at }] });
      keys.close();
    },
    { key: KEY, filed: chatId(2), about: MEMORY_ABOUT_FOLDER_ID },
  );

const readSaved = (page: Page): Promise<Saved> =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((done, fail) => {
      const request = indexedDB.open('dialogia');
      request.onsuccess = () => done(request.result);
      request.onerror = () => fail(request.error);
    });
    const tables: Record<string, Record<string, unknown>[]> = {};
    for (const table of db.objectStoreNames) {
      tables[table] = await new Promise((done) => {
        const request = db.transaction(table).objectStore(table).getAll();
        request.onsuccess = () => done(request.result);
      });
    }
    const { version } = db;
    db.close();
    return {
      version,
      tables,
      preferences: JSON.parse(localStorage.getItem('dialogia-ui') ?? '{}').state,
    };
  });

function expectKept(before: Saved, after: Saved) {
  const only = (row: Row, fields: string[]) => Object.fromEntries(fields.map((f) => [f, row[f]]));
  for (const [table, fields] of Object.entries(KEPT)) {
    const now = new Map(after.tables[table]?.map((row) => [row.id, only(row, fields)]));
    for (const row of before.tables[table] ?? []) {
      expect(now.get(row.id), `${table} ${String(row.id)}`).toEqual(only(row, fields));
    }
  }
  expect(only(after.preferences, PREFERENCES)).toEqual(only(before.preferences, PREFERENCES));
}

async function ask(page: Page, text: string) {
  const request = page.waitForRequest(
    (sent) => sent.url().endsWith('/chat/completions') && !!sent.postData()?.includes(text),
  );
  const box = page.getByRole('textbox', { name: 'Ask anything' });
  await box.fill(text);
  await box.press('Enter');
  expect((await request).headers().authorization, 'the saved key').toBe(`Bearer ${KEY}`);
  await expect(page.locator('[data-mid]').last()).toContainText('The end.');
  await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible();
}

async function journey(engine: BrowserType, live: { sha: string; dist: string }, next: string) {
  const say = (line: string) => console.log(`  ${engine.name().padEnd(8)} ${line}`);
  let serving = live.dist;
  const [site, model] = await Promise.all([
    serveBuild(() => serving),
    serveModel('A short answer. The end.'),
  ]);
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.setDefaultTimeout(15_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // tsx names the functions it compiles through a helper the page does not have.
  await page.addInitScript('globalThis.__name ??= (fn) => fn');
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) =>
    route.fulfill({ json: { data: [] } }),
  );
  const chat = (n: number) => page.getByText(`Saved conversation ${n}`, { exact: true }).first();

  await page.goto(site.url);
  await seedUser(page, model.url, HISTORY);
  await seedTheRest(page);
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.reload();
  await chat(1).click();
  await ask(page, 'Asked before the release');
  const oldBuild = await build(page);

  serving = next;
  await ask(page, 'Asked in a tab left open across the release');
  const before = await readSaved(page);
  const reloads = await reloadInto(page, oldBuild);
  // The old page may have asked for a file the new build no longer has; only the new one's
  // errors are this checkout's.
  errors.length = 0;
  await expect(chat(1)).toBeVisible();
  await expect(page.getByText('Harbour notes').first()).toBeVisible();
  say(`the new build runs after ${reloads === 1 ? 'one reload' : `${reloads} reloads`}`);

  await chat(3).click();
  await expect(page.getByText('Question 10 in chat 3')).toBeVisible();
  await ask(page, 'Asked on the new build');
  await page.reload();
  await expect(page.getByText('Asked on the new build').first()).toBeVisible();
  const after = await readSaved(page);
  expectKept(before, after);
  say(`kept ${before.tables.chats.length} chats, ${before.tables.messages.length} messages,`);
  say('the folder, the note, the lesson, the key and the server');

  expect(errors, 'errors on the new build').toEqual([]);

  if (after.version === before.version) {
    serving = live.dist;
    await reloadInto(page, await build(page));
    await chat(3).click();
    await expect(page.getByText('Asked on the new build').first()).toBeVisible();
    await ask(page, 'Asked after going back');
    expectKept(after, await readSaved(page));
    say('a rollback opens the same chats');
  } else {
    say(`a rollback cannot open this data: the database went ${before.version} → ${after.version}`);
  }
  await browser.close();
  site.close();
  model.close();
}

async function main() {
  const at = process.argv.indexOf('--from');
  const live = buildOf(at < 0 ? 'origin/release' : process.argv[at + 1]);
  const next = resolve('dist');
  if (!existsSync(join(next, 'index.html'))) throw new Error('No build in dist/');
  console.log(`From ${live.sha} to this checkout:`);
  await Promise.all([chromium, webkit].map((engine) => journey(engine, live, next)));
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
