// A whole tutor lesson, clicked through as a learner would, at the size the project sets: the
// opening questions, a plan, a quiz with a mistake in it, another, a typed answer, the end of a topic and the
// start of the next. The mock plays the tutor (mock/tutor.ts); the app's part is all real.

import type { Page } from '@playwright/test';
import { isPhone, openSettings, openSettingsPage } from './backup';
import { connectMock, expect, send, test } from './fixtures';

/** A server starts with every capability off; the tutor needs tools. */
export async function allowTools(page: Page) {
  await openSettings(page);
  await openSettingsPage(page, 'Connections');
  const tools = page.getByRole('checkbox', { name: /^Tools/ });
  if (!(await tools.isVisible())) await page.getByRole('button', { name: /localhost/ }).click();
  // Setting up, not the thing tested: on a busy machine the page can still be settling under
  // the first click. Asked again, `check` leaves a ticked box alone.
  await expect(() => tools.check({ timeout: 2_000 })).toPass({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Close settings' }).click();
}

/** Answers a quiz question on its own card, since an earlier card stays on the page. */
async function answer(page: Page, question: string, choice: string, verdict: string) {
  const card = page.locator('.exercise').filter({ hasText: question });
  await card.getByRole('button', { name: choice }).click();
  await card.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(card.getByText(verdict, { exact: true })).toBeVisible();
  return card;
}

export function defineLesson() {
  test('a lesson runs from its opening questions to the second topic, and survives a reload', async ({
    page,
  }) => {
    test.slow();
    await connectMock(page);
    await allowTools(page);
    const main = page.getByRole('main');
    await page.getByRole('button', { name: 'Learn', exact: true }).click();
    await expect(page.getByText(/cannot use tools/)).toHaveCount(0);
    await send(page, 'Teach me linear equations');

    // The opening questions: choosing one moves on to the next.
    await expect(main.getByText('When is the test?')).toBeVisible();
    await page.getByRole('button', { name: 'This week' }).click();
    await page.getByRole('button', { name: 'Nothing yet' }).click();
    await page.getByRole('button', { name: 'Send answers' }).click();

    await page.getByRole('button', { name: 'Approve plan' }).click();
    await expect(main.getByText('Approved the plan')).toBeVisible();

    // One right, one wrong: the wrong one shows the right answer beside the learner's own.
    const first = await answer(page, 'What undoes adding 3?', 'Subtracting 3', 'Correct');
    await first.getByRole('button', { name: 'Next' }).click();
    const missed = await answer(page, 'What undoes doubling?', 'Doubling again', 'Not quite');
    await expect(missed.getByText('Right answer')).toBeVisible();
    await expect(main.getByText('Answered the quiz: 1 of 2 right')).toBeVisible();

    // Under the reply, what it did to the checklist.
    const note = page.getByRole('complementary', { name: 'What the tutor noted' }).last();
    await expect(note.getByRole('button', { name: /^Undo an operation Not yet$/ })).toBeVisible();

    const third = await answer(page, 'What undoes halving?', 'Doubling', 'Correct');
    await third.getByRole('button', { name: 'Next' }).click();
    await answer(page, 'What undoes subtracting 5?', 'Adding 5', 'Correct');
    await expect(main.getByText('Answered the quiz: 2 of 2 right')).toBeVisible();

    if (!isPhone(page)) {
      // A line of the Learning Hub opens on the learner's own answers.
      const hub = page.locator('.learning-panel');
      await hub.getByRole('button', { name: /^Undo an operation Right once/ }).click();
      await expect(hub.getByText('“Doubling again”')).toBeVisible();
    }

    // A second right answer, in words: the tutor closes the topic, on its second try, and the
    // mark that comes after its reply ticks the line. The learner goes on.
    await send(page, 'You multiply by 4');
    const seam = page.getByRole('region', { name: 'End of topic: Inverse operations' });
    await expect(seam.getByText('Topic 1 of 2 finished')).toBeVisible();
    await expect(seam.getByText(/^1 of 1 shown\./)).toBeVisible();
    await expect(note.getByText('Right twice on your own')).toBeVisible();
    await seam.getByRole('button', { name: 'Go on: One-step equations' }).click();
    await expect(main.getByText('Going on: One-step equations')).toBeVisible();
    await expect(main.getByText('To solve x + 3 = 7, undo the adding.')).toBeVisible();

    await page.reload();
    await expect(seam.getByText(/Next: One-step equations/)).toBeVisible();
    await expect(main.getByText('Answered the quiz: 1 of 2 right')).toBeVisible();
    if (!isPhone(page)) {
      await expect(page.getByText('1 of 2 topics done')).toBeVisible();
      await expect(page.getByText('1 of 2 shown', { exact: true })).toBeVisible();
    }
  });
}
