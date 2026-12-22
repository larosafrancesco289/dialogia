import { connectMock, expect, REPLY_END, test } from './fixtures';

/** Set on the page, and gone if it is ever reloaded. */
const markPage = () => Object.assign(window, { samePage: true });
const isSamePage = () => 'samePage' in window;

async function chooseLongReplies(page: Parameters<typeof connectMock>[0]) {
  await page.locator('.model-picker-trigger').first().click();
  await page.getByRole('option', { name: /mock-long/ }).click();
}

test.describe('when a part of the app will not download', () => {
  test.use({ expectedError: /Failed to load resource|Failed to fetch dynamically|math renderer/ });

  test('a reply that needed it is still written to its end, on the same page', async ({ page }) => {
    // Maths and a code language, wanted for the first time in the middle of a reply.
    await page.route(/\/assets\/.*(katex|prism-typescript).*\.js$/, (route) => route.abort());
    await connectMock(page);
    await chooseLongReplies(page);
    await page.evaluate(markPage);
    await page.getByRole('textbox', { name: 'Ask anything' }).fill('Write me something long');
    await page.keyboard.press('Enter');

    const main = page.getByRole('main');
    await expect(main.getByText('That is the end.')).toBeVisible({ timeout: 20_000 });
    await expect(main.getByText('function add(a: number, b: number): number')).toBeVisible();
    expect(await page.evaluate(isSamePage), 'the page was never reloaded').toBe(true);
  });

  test('a tab left open across a release reloads into the new build', async ({ page }) => {
    await connectMock(page);
    await page.getByRole('textbox', { name: 'Ask anything' }).fill('Hello');
    await page.keyboard.press('Enter');
    await expect(page.getByText(REPLY_END)).toBeVisible();

    await page.evaluate(markPage);
    await page.route(/\/index\.html\?build=/, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<script type="module" src="/assets/index-newer.js"></script>',
      }),
    );
    await page.route(/\/assets\/MemoryPage-[^/]+\.js$/, (route) => route.abort(), { times: 2 });
    await page.getByRole('button', { name: 'Open memory' }).click();
    await expect.poll(() => page.evaluate(isSamePage).catch(() => true)).toBe(false);
    await expect(page.getByText(REPLY_END)).toBeVisible();
  });
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });

  test('after one visit the app opens with no network, its parts included', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state))
      .toBe('activated');
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome to Dialogia' })).toBeVisible();
    await page.getByRole('button', { name: 'Open settings' }).click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await context.setOffline(false);
  });
});
