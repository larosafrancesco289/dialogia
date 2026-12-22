import { connectMock, expect, send, test } from './fixtures';

test.use({ expectedError: /The app failed to render|deliberately broken/ });

test('when the app itself fails to draw, it says the chats are safe and offers a reload', async ({
  page,
}) => {
  // The chunk that renders replies, broken as a bad release might break it.
  await page.route(/\/MarkdownRenderer-[^/]+\.js$/, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: 'const broken = () => { throw new Error("deliberately broken"); }; export { broken as MarkdownRenderer, broken as t };',
    }),
  );
  await connectMock(page);
  await send(page, 'Hello');
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible();
  await expect(page.getByText('nothing is lost')).toBeVisible();

  await page.unroute(/\/MarkdownRenderer-[^/]+\.js$/);
  const reloaded = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Reload' }).click();
  await reloaded;
  // A real release has another name for the mended file. Under this one, Safari keeps the
  // broken file for as long as the tab lives, so the chat is looked for in a new tab.
  const mended = await page.context().newPage();
  await mended.goto('/');
  await expect(mended.getByRole('main').getByText('Hello')).toBeVisible();
});
