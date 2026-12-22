import { chatId, seedHistory } from './bench/seed';
import { connectMock, expect, test } from './fixtures';

const CHATS = 420;

test('a long list of chats grows as it is scrolled, and always reaches the oldest', async ({
  page,
}) => {
  await connectMock(page);
  await seedHistory(
    page,
    { chats: CHATS, messagesPerChat: 2, chatsWithImages: 0, imageBytes: 0 },
    'endpoint:mock/mock-fast',
  );
  // Reopened on a chat deep in the list, which is drawn at once with all above it.
  await page.evaluate((id) => {
    const saved = JSON.parse(localStorage.getItem('dialogia-ui') ?? '{}');
    saved.state.selectedChatId = id;
    localStorage.setItem('dialogia-ui', JSON.stringify(saved));
    sessionStorage.clear();
  }, chatId(250));
  await page.reload();

  const rows = page.locator('.chat-item');
  await expect(page.locator('.chat-item.selected')).toHaveText(/Saved conversation 250/);
  expect(await rows.count(), 'not every chat is drawn').toBeLessThan(CHATS);

  const oldest = page.getByRole('link', { name: `Saved conversation ${CHATS - 1}`, exact: true });
  await expect(async () => {
    await rows.last().scrollIntoViewIfNeeded();
    await expect(oldest).toBeVisible({ timeout: 200 });
  }).toPass({ timeout: 10_000 });
});
