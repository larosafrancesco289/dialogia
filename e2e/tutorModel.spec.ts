import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const listed = (id: string, display_name: string) => ({
  type: 'model',
  id,
  display_name,
  created_at: '2026-12-01T00:00:00Z',
  max_input_tokens: 1_000_000,
});

/** Connects an Anthropic key whose account offers Sonnet and Haiku. */
async function connectClaude(page: Page) {
  await page.route('https://api.anthropic.com/v1/**', (route) =>
    route.fulfill({
      json: {
        data: [
          listed('claude-sonnet-5-6', 'Claude Sonnet 5.6'),
          listed('claude-haiku-5-5', 'Claude Haiku 5.5'),
        ],
        has_more: false,
      },
    }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Other ways to connect' }).click();
  await page.getByText('Anthropic key', { exact: true }).click();
  await page.getByRole('textbox', { name: /key/i }).fill('sk-ant-api03-test');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
}

test('on a Claude key the tutor is Sonnet, says what a lesson costs, and Haiku is one press away', async ({
  page,
}) => {
  await connectClaude(page);
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await expect(page.getByText('A lesson costs about $0.47 with Claude Sonnet 5.6')).toBeVisible();

  await page.getByRole('button', { name: /^Tutor model: Claude Sonnet 5.6/ }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings
    .getByRole('button', { name: 'Use Claude Haiku 5.5, about $0.02 a lesson' })
    .click();
  await expect(
    settings.getByText('A lesson costs about $0.02 with Claude Haiku 5.5'),
  ).toBeVisible();
  // And back again, the same way.
  await expect(
    settings.getByRole('button', { name: 'Use Claude Sonnet 5.6, about $0.47 a lesson' }),
  ).toBeVisible();

  // The choice outlives the default.
  await page.reload();
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await expect(page.getByText('A lesson costs about $0.02 with Claude Haiku 5.5')).toBeVisible();
});

test('an update that moved lessons to Sonnet says so, and one press goes back for good', async ({
  page,
}) => {
  await connectClaude(page);
  await expect(page.getByRole('textbox', { name: 'Ask anything' })).toBeVisible();
  // As the version before saved it, whether Haiku was picked or only the default.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('dialogia-ui') ?? '{}');
    saved.version = 9;
    saved.state.ui.tutor.defaultModelId = 'anthropic/claude-haiku-5.5';
    localStorage.setItem('dialogia-ui', JSON.stringify(saved));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  const notice = page.getByText('Lessons now use Claude Sonnet 5.6, about $0.47 each.');
  await expect(notice).toBeVisible();
  await page.getByRole('button', { name: 'Go back to Claude Haiku 5.5' }).click();
  await expect(notice).toBeHidden();
  await expect(page.getByText('A lesson costs about $0.02 with Claude Haiku 5.5')).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await expect(page.getByText('A lesson costs about $0.02 with Claude Haiku 5.5')).toBeVisible();
  await expect(notice).toBeHidden();
});
