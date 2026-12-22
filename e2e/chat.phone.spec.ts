import { test, expect, connectMock, send, REPLY_END } from './fixtures';

test('on a phone the first run, a send and the reply fit the screen', async ({ page }) => {
  await connectMock(page);
  await send(page, 'Hello from a phone');
  await expect(page.getByRole('main').getByText(REPLY_END)).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'no sideways scroll').toBeLessThanOrEqual(0);
});

test('on a phone, messages can be searched from the chat list', async ({ page }) => {
  await connectMock(page);
  await send(page, 'Tell me about lighthouses');
  await expect(page.getByText(REPLY_END)).toBeVisible();

  await page.getByRole('button', { name: 'Chats' }).click();
  const drawer = page.getByRole('navigation', { name: 'Chats' });
  await drawer.getByRole('textbox', { name: 'Search chats' }).fill('lighthouses');
  await drawer.getByRole('button', { name: 'Search messages for “lighthouses”' }).click();
  await page.getByRole('option', { name: /Tell me about lighthouses/ }).click();

  // The list steps aside for what was found in it.
  await expect(drawer).toBeHidden();
  await expect(page.locator('.is-jump-highlight')).toContainText('Tell me about lighthouses');
});

test('on a phone the chat list opens even before its animation has downloaded', async ({
  page,
}) => {
  await page.route(/\/assets\/motionFeatures-[^/]+\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await route.continue();
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Chats' }).click();
  const drawer = page.getByRole('navigation', { name: 'Chats' });
  await expect(drawer).toBeInViewport();
  await expect(drawer).toBeFocused();
});

test('on a phone, Copy in the sheet a long press opens says it copied', async ({ page }) => {
  await connectMock(page);
  await send(page, 'Hello from a phone');
  await expect(page.getByRole('main').getByText(REPLY_END)).toBeVisible();
  // Not every engine lets a test read the clipboard, so what is written is kept here.
  await page.evaluate(() => {
    navigator.clipboard.writeText = async (text) => void Object.assign(window, { copied: text });
  });

  const reply = page.getByRole('article', { name: 'Reply' });
  await reply.dispatchEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true });
  const sheet = page.getByRole('dialog', { name: 'Reply actions' });
  // iOS selects what is under the finger when a press turns long, which is the sheet by then.
  expect(await sheet.evaluate((el) => getComputedStyle(el).webkitUserSelect)).toBe('none');
  await sheet.getByText('Copy').click();
  await expect(page.getByText('Copied', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as { copied?: string }).copied)).toContain(REPLY_END);
});
