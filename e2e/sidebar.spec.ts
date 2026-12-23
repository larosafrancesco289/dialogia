import { chatId, seedHistory } from './bench/seed';
import { connectMock, expect, REPLY_END, send, test } from './fixtures';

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

test('the header says where you are, the composer who you write to, the sidebar holds the rest', async ({
  page,
}) => {
  await connectMock(page);
  const main = page.getByRole('main');
  const sidebar = page.getByRole('complementary');
  await send(page, 'Hello');
  await expect(main.getByText(REPLY_END)).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Mock title', level: 1 })).toBeVisible();

  // The list of models opens over the composer, whole, and the choice is named there.
  const model = main.locator('.composer-chrome').getByRole('button', { name: /mock-/ });
  await model.click();
  await expect(page.getByRole('option', { name: /mock-long/ })).toBeInViewport({ ratio: 1 });
  await page.getByRole('option', { name: /mock-long/ }).click();
  await expect(model).toHaveText(/mock-long/);

  // Each way around is in one place: the sidebar, or the header while it is folded.
  const ways = ['New chat', 'Open memory', 'Open settings'];
  for (const name of ways) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(1);
    await expect(sidebar.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Toggle sidebar' }).click();
  for (const name of [...ways, 'Search chats and messages']) {
    await expect(main.getByRole('button', { name, exact: true })).toBeVisible();
  }
});

test('a chat’s menu is worked from the keyboard, and a folder’s does not fold it', async ({
  page,
}) => {
  await connectMock(page);
  await send(page, 'Hello');
  await expect(page.getByRole('main').getByText(REPLY_END)).toBeVisible();
  const sidebar = page.getByRole('complementary');
  const more = sidebar.getByRole('button', { name: 'Actions for Mock title' });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Rename' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(more).toBeFocused();

  // Filed in a new folder, from the same button.
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'New folder' }).click();
  await page.getByRole('textbox', { name: 'New folder name' }).fill('Letters');
  await page.keyboard.press('Enter');
  const fold = sidebar.getByRole('button', { name: /^Letters/ });
  await expect(fold).toBeVisible();

  const folded = await fold.getAttribute('aria-expanded');
  await fold.hover();
  await sidebar.getByRole('button', { name: 'Folder actions for Letters' }).click();
  await page.getByRole('menuitem', { name: 'Rename folder' }).click();
  await page.getByRole('textbox', { name: 'Folder name' }).fill('Post');
  await page.keyboard.press('Enter');
  await expect(sidebar.getByRole('button', { name: /^Post/ })).toHaveAttribute(
    'aria-expanded',
    folded ?? '',
  );
});
