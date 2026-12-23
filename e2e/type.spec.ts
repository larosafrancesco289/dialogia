// The typefaces the pages are set in. A face can be declared, computed and never drawn: the
// browser falls back to a system serif without a word, so this asks which faces were loaded.

import { expect, test } from './fixtures';

test('the welcome page is set in its own faces, not a fallback', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const loaded = [...document.fonts].filter((face) => face.status === 'loaded');
        return [
          ...new Set(loaded.map((face) => `${face.family.replaceAll('"', '')} ${face.style}`)),
        ];
      }),
    )
    .toEqual(
      expect.arrayContaining([
        'Newsreader Variable italic',
        'Newsreader Variable normal',
        'Plus Jakarta Sans Variable normal',
      ]),
    );
});
