// The sample lesson, as someone with no key meets it: opened from the welcome page, played to
// its end, and on to a lesson of their own. Nothing in it may ask a model for anything.

import { expect, test } from './fixtures';
import { isPhone } from './backup';

export function defineSample() {
  test('a first visitor plays the sample with no key, keeps their place, and is shown the way on', async ({
    page,
  }) => {
    const asked: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST') asked.push(request.url());
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Try the lesson' }).click();
    const main = page.getByRole('main');
    const replies = page.getByRole('group', { name: 'Sample lesson' });
    const say = (words: string) => replies.getByRole('button', { name: words }).click();

    // Played from a script: nowhere to type, no model to name, nothing to redo.
    await expect(main.getByText('why is it warmer in summer than in winter?')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Ask anything' })).toHaveCount(0);
    await say('The Earth is closer to the Sun in summer.');
    await page.getByRole('button', { name: 'Approve plan' }).click();

    // The question is in sight above its choices.
    await expect(replies.getByRole('button', { name: /^Then it can’t be/ })).toBeVisible();
    await expect(main.getByText(/it’s winter in Australia/)).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Edit message' })).toHaveCount(0);

    // Closed halfway, it comes back to the same choice.
    await page.reload();
    await say('Maybe the half that has summer leans closer to the Sun.');
    await expect(main.getByText(/You thought the half that has summer/).first()).toBeVisible();
    await say('It spreads out, so each spot gets less light.');

    const card = page.locator('.exercise').filter({ hasText: 'Question' });
    await card.getByRole('button', { name: 'There would be almost none' }).click();
    await card.getByRole('button', { name: 'Check', exact: true }).click();
    await card.getByRole('button', { name: 'Next', exact: true }).click();
    await card.getByRole('button', { name: 'The Sun stays low' }).click();
    await card.getByRole('button', { name: 'Check', exact: true }).click();
    // The last explanation is theirs to read before the lesson moves on.
    await expect(card.getByText(/A low Sun and short days matter/)).toBeVisible();
    await say('Go on');

    await expect(main.getByText('Answered the quiz: 2 of 2 right')).toBeVisible();
    await expect(main.getByText(/^That makes 1 of 2 shown in this topic/)).toBeVisible();
    await say('I’m not sure about one of those yet.');
    await expect(
      main.getByText(/^Noted: that one is open again, so it’s 0 of 2 now/),
    ).toBeVisible();
    if (!isPhone(page)) {
      // The topic in hand stands open in the Learning Hub: its checklist, with their own words behind it.
      const hub = page.locator('.learning-panel');
      await hub.getByRole('button', { name: /^Check whether distance/ }).click();
      await expect(
        hub.getByText('“Maybe the half that has summer leans closer to the Sun.”').first(),
      ).toBeVisible();
    }

    await replies.getByRole('button', { name: 'Connect a model' }).click();
    await expect(page.getByRole('dialog', { name: 'Connect a model' })).toBeVisible();
    expect(asked, 'nothing was sent anywhere').toEqual([]);
  });
}
