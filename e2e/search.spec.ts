import type { Page } from '@playwright/test';
import { test, expect, connectMock, send, REPLY_END } from './fixtures';

/** The words the page marks as the ones searched for. */
const marked = (page: Page, words: string) =>
  expect(page.locator(`[data-marks="${words}"] > span`).first());

test('quick search finds a message in another chat and jumps to it', async ({ page }) => {
  await connectMock(page);
  await send(page, 'First conversation about marmalade');
  const main = page.getByRole('main');
  await expect(main.getByText(REPLY_END)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible();

  // Start a second chat so the first one is no longer active.
  await page.getByRole('button', { name: 'New chat', exact: true }).click();
  await expect(main.getByText(/marmalade/)).toHaveCount(0);
  await send(page, 'Second conversation about glaciers');
  await expect(main.getByText(REPLY_END)).toBeVisible();

  // Open quick search via the header button and search for a word in the first chat.
  await page.getByRole('button', { name: 'Search chats and messages' }).click();
  const dialog = page.getByRole('dialog', { name: 'Search chats and messages' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('combobox').fill('marmalade');

  const hit = dialog.getByRole('option', { name: /marmalade/i }).first();
  await expect(hit).toBeVisible();
  await hit.click();

  await expect(dialog).toBeHidden();
  const targetMessage = main.locator('[data-mid]', {
    hasText: 'First conversation about marmalade',
  });
  await expect(targetMessage).toBeVisible();
  await expect(targetMessage).toHaveClass(/is-jump-highlight/);
});

test('desktop keyboard shortcuts open quick search, toggle the sidebar, and open Settings', async ({
  page,
}) => {
  await connectMock(page);

  // The app takes Cmd on a Mac and Ctrl elsewhere, by what the browser says it runs on. That
  // is not always this machine: Playwright's desktop Chrome says Windows wherever it is.
  const platform = await page.evaluate(
    () =>
      (navigator as Navigator & { userAgentData?: { platform: string } }).userAgentData?.platform ??
      navigator.platform,
  );
  const mod = /mac/i.test(platform) ? 'Meta' : 'Control';
  await page.keyboard.press(`${mod}+k`);
  const dialog = page.getByRole('dialog', { name: 'Search chats and messages' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  const toggle = page.getByRole('button', { name: 'Toggle sidebar' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press(`${mod}+b`);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press(`${mod}+b`);
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');

  await page.keyboard.press(`${mod}+,`);
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
});

test('the sidebar’s search goes on from titles to what was said', async ({ page }) => {
  await connectMock(page);
  await send(page, 'Tell me about lighthouses');
  await expect(page.getByText(REPLY_END)).toBeVisible();

  const sidebar = page.getByRole('complementary');
  await sidebar.getByRole('textbox', { name: 'Search chats' }).fill('lighthouses');
  await expect(sidebar.getByText('No chats match “lighthouses”.')).toBeVisible();
  await sidebar.getByRole('button', { name: 'Search messages for “lighthouses”' }).click();

  const dialog = page.getByRole('dialog', { name: 'Search chats and messages' });
  await expect(dialog.getByRole('combobox')).toHaveValue('lighthouses');
  await dialog.getByRole('option', { name: /Tell me about lighthouses/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.is-jump-highlight')).toContainText('Tell me about lighthouses');
});

test('a match far up a long reply is brought on screen and marked', async ({ page }) => {
  await connectMock(page);
  await page.locator('.model-picker-trigger').first().click();
  await page.getByRole('option', { name: /mock-long/ }).click();
  await send(page, 'Write me something long');
  const main = page.getByRole('main');
  await expect(main.getByText('That is the end.')).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'Search chats and messages' }).click();
  const dialog = page.getByRole('dialog', { name: 'Search chats and messages' });
  await dialog.getByRole('combobox').fill('italic');
  await dialog
    .getByRole('option', { name: /italic/ })
    .first()
    .click();

  await marked(page, 'italic').toBeVisible();
  // The message is washed with colour too, not only given a class for it.
  await expect(main.getByRole('article', { name: 'Reply' })).not.toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  );
  const word = main.getByText('italic', { exact: true });
  await expect(word).toBeInViewport();
  const [mark, on] = await Promise.all([
    page.locator('[data-marks] > span').first().boundingBox(),
    word.boundingBox(),
  ]);
  expect(Math.abs(mark!.x - on!.x), 'the mark is on the word').toBeLessThan(3);
  expect(Math.abs(mark!.y - on!.y), 'the mark is on the word').toBeLessThan(8);
});

test('a phone’s keyboard going away as a result is picked does not lose the match', async ({
  page,
}) => {
  await connectMock(page);
  await page.locator('.model-picker-trigger').first().click();
  await page.getByRole('option', { name: /mock-long/ }).click();
  await send(page, 'Write me something long');
  const main = page.getByRole('main');
  await expect(main.getByText('That is the end.')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible();

  // The list stands at its end, shortened as by a keyboard, and grows back over the frames
  // after the tap, as it does when the keyboard slides away.
  await page.evaluate(() => {
    const list = document.querySelector<HTMLElement>('.message-list')!;
    list.style.height = '40%';
    list.scrollTop = list.scrollHeight;
    const grow = (percent: number) => {
      list.style.height = `${percent}%`;
      if (percent < 100) requestAnimationFrame(() => grow(percent + 4));
    };
    document.addEventListener('click', (event) => {
      if ((event.target as Element).closest('[role="option"]')) grow(40);
    });
  });
  await page.getByRole('button', { name: 'Search chats and messages' }).click();
  const dialog = page.getByRole('dialog', { name: 'Search chats and messages' });
  await dialog.getByRole('combobox').fill('italic');
  await dialog
    .getByRole('option', { name: /italic/ })
    .first()
    .click();
  await marked(page, 'italic').toBeVisible();
  await page.waitForTimeout(1000);
  await expect(main.getByText('italic', { exact: true })).toBeInViewport();
});

test('a match in the folded part of a long question is unfolded', async ({ page }) => {
  await connectMock(page);
  const lines = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of a long question`);
  await send(page, [...lines, 'and a pomegranate at the end'].join('\n'));
  const main = page.getByRole('main');
  await expect(main.getByText(REPLY_END)).toBeVisible();

  await page.getByRole('button', { name: 'Search chats and messages' }).click();
  const dialog = page.getByRole('dialog', { name: 'Search chats and messages' });
  await dialog.getByRole('combobox').fill('pomegranate');
  await dialog
    .getByRole('option', { name: /pomegranate/ })
    .first()
    .click();
  await expect(main.getByRole('button', { name: 'Show less' })).toBeVisible();
  // Where the words are, not only the message they are in.
  await marked(page, 'pomegranate').toBeInViewport();
});
