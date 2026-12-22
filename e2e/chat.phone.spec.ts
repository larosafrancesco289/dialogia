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
