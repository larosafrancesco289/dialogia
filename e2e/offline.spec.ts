import { readdirSync } from 'node:fs';
import { serveBuild } from './bench/servers';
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

  test('a page that will not come says so, and the reply under it goes on', async ({ page }) => {
    await page.route(/\/assets\/MemoryPage-[^/]+\.js$/, (route) => route.abort());
    await connectMock(page);
    await page.evaluate(markPage);
    await page.getByRole('textbox', { name: 'Ask anything' }).fill('Hello [tick=150]');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();

    await page.getByRole('button', { name: 'Open memory' }).click();
    await expect(page.getByText('This part of the app did not load.')).toBeVisible();
    await expect(page.getByText(REPLY_END)).toBeVisible({ timeout: 20_000 });
    expect(await page.evaluate(isSamePage), 'the page was never reloaded').toBe(true);
  });

  test('a reply is plain text when what draws it will not come', async ({ page }) => {
    await page.route(/\/assets\/MarkdownRenderer-[^/]+\.js$/, (route) => route.abort());
    await connectMock(page);
    await page.getByRole('textbox', { name: 'Ask anything' }).fill('Hello');
    await page.keyboard.press('Enter');
    await expect(page.getByText(REPLY_END)).toBeVisible();
  });

  test('a module’s panels are left out, and the chat works without them', async ({ page }) => {
    await page.route(/\/assets\/(Tutor|Welcome|Learn)[^/]+\.js$/, (route) => route.abort());
    await connectMock(page);
    await page.getByRole('textbox', { name: 'Ask anything' }).fill('Hello');
    await page.keyboard.press('Enter');
    await expect(page.getByText(REPLY_END)).toBeVisible();
  });

  test('Settings slides in even if the animation engine took two tries', async ({ page }) => {
    // A browser fails a module it once could not fetch again without asking for it.
    await page.route(/\/assets\/motionFeatures-[^/]+\.js/, (route) => route.abort(), { times: 1 });
    await connectMock(page);
    await page.getByRole('button', { name: 'Open settings' }).click();
    await expect(page.getByRole('tab', { name: 'Appearance' })).toBeInViewport();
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

  test('after one visit the app opens with no network, its parts included', async ({ page }) => {
    // A server of its own, to take away: Playwright cannot put WebKit offline.
    const site = await serveBuild('dist');
    await page.goto(site.url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state))
      .toBe('activated');
    site.close();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome to Dialogia' })).toBeVisible();
    await page.getByRole('button', { name: 'Open settings' }).click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  });

  test('a file the site no longer has is not kept as if it were there', async ({ page }) => {
    // The host answers with the page itself, and under a script's address that would stand in
    // for the script after a release is taken back.
    const site = await serveBuild('dist');
    await page.goto(site.url);
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state))
      .toBe('activated');
    const [real] = readdirSync('dist/assets/on-demand').filter((name) => name.endsWith('.js'));
    await page.evaluate(async (real) => {
      for (const name of ['gone-1234.js', real]) await fetch(`/assets/on-demand/${name}`);
    }, real);
    const kept = () =>
      page.evaluate(async () => {
        const cache = await caches.open('dialogia-assets');
        return (await cache.keys()).map(({ url }) => url.split('/').at(-1));
      });
    await expect.poll(kept).toContain(real);
    expect(await kept()).toEqual([real]);
    site.close();
  });
});
