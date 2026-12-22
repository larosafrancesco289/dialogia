// Module: bench/seed
// Responsibility: A long-time user's history, the same on every run, written straight
// into the page's IndexedDB so the benchmark and the upgrade check start where real people
// are, not at an empty app.

import type { Page } from '@playwright/test';
import { buildEndpointModelId } from '@/lib/transport/endpoints';

export type SeedSize = {
  chats: number;
  messagesPerChat: number;
  /** Chats whose first message carries an image, as a data URL. */
  chatsWithImages: number;
  imageBytes: number;
};

export const HEAVY_USER: SeedSize = {
  chats: 400,
  messagesPerChat: 24,
  chatsWithImages: 40,
  imageBytes: 600_000,
};

/** Id of the chat at `index`; 0 is the most recent and sits first in the sidebar. */
export const chatId = (index: number) => `bench-${String(index).padStart(4, '0')}`;

/** First run: connects the server at `modelUrl`, then puts a history of `size` under it. */
export async function seedUser(page: Page, modelUrl: string, size: SeedSize): Promise<void> {
  await page.getByRole('button', { name: 'Other ways to connect' }).click();
  await page.getByRole('button', { name: /Your own server/ }).click();
  await page.getByRole('textbox', { name: 'Server address' }).fill(`${modelUrl}/v1`);
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await page.getByRole('textbox', { name: 'Ask anything' }).waitFor();
  // The app names a server's models after the endpoint it made for it.
  const endpoint = await page.evaluate(
    () => JSON.parse(localStorage.getItem('dialogia-ui') ?? '{}').state.customEndpoints[0].id,
  );
  await seedHistory(page, size, buildEndpointModelId(endpoint, 'bench'));
}

export async function seedHistory(page: Page, size: SeedSize, modelId: string): Promise<void> {
  await page.evaluate(
    async ({ size, modelId }) => {
      const id = (index: number) => `bench-${String(index).padStart(4, '0')}`;
      const now = Date.now();
      const prose = (n: number) =>
        `Paragraph ${n}. The harbour was quiet by the time the last boat came in, and **nobody** on the quay spoke of the *weather* or of \`tides.json\`.`;
      const reply = (chat: number, n: number) =>
        [
          `## Answer ${chat}.${n}`,
          prose(n),
          '1. First point, with a little detail.\n2. Second point, inline.\n3. Third point.',
          n % 6 === 1
            ? '```ts\nexport function add(a: number, b: number): number {\n  // Sum of both\n  return a + b;\n}\n```'
            : prose(n + 1),
          n % 8 === 3 ? '| Column A | Column B |\n| --- | --- |\n| one | two |' : prose(n + 2),
          chat % 97 === 0 && n === 1 ? 'The word zanzibar appears only here.' : prose(n + 3),
        ].join('\n\n');
      const settings = {
        modelId,
        system: 'You are a helpful assistant.',
        generation: {},
        ui: {
          showThinkingByDefault: false,
          showStats: true,
          showToolCallLog: true,
          showDebugRawJson: false,
        },
        features: { search: { enabled: false, provider: 'openrouter' } },
      };
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('dialogia');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const tx = db.transaction(['chats', 'messages'], 'readwrite');
      const chats = tx.objectStore('chats');
      const messages = tx.objectStore('messages');
      const image = `data:image/png;base64,${'A'.repeat(size.imageBytes)}`;
      for (let c = 0; c < size.chats; c += 1) {
        const at = now - (c + 1) * 3_600_000;
        chats.put({
          id: id(c),
          title: `Saved conversation ${c}`,
          createdAt: at,
          updatedAt: at,
          settings,
        });
        for (let m = 0; m < size.messagesPerChat; m += 1) {
          const user = m % 2 === 0;
          messages.put({
            id: `${id(c)}-m${String(m).padStart(3, '0')}`,
            chatId: id(c),
            role: user ? 'user' : 'assistant',
            content: user ? `Question ${m} in chat ${c}: what happened next?` : reply(c, m),
            createdAt: at + m * 1000,
            ...(user ? {} : { model: modelId, finishReason: 'stop' }),
            ...(m === 0 && c > 0 && c <= size.chatsWithImages
              ? {
                  attachments: [
                    {
                      id: `img-${c}`,
                      kind: 'image',
                      name: 'photo.png',
                      mime: 'image/png',
                      dataURL: image,
                    },
                  ],
                }
              : {}),
          });
        }
      }
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { size, modelId },
  );
}
