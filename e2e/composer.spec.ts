import { connectMock, expect, REPLY_END, send, test } from './fixtures';

const composer = 'Ask anything';

test('a draft, its words and its files, stays with the chat it was written in', async ({
  page,
}) => {
  await connectMock(page);
  await send(page, 'First chat');
  await expect(page.getByText(REPLY_END)).toBeVisible();

  const field = page.getByRole('textbox', { name: composer });
  await field.fill('Half a thought');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Some notes'),
  });
  await expect(page.getByRole('button', { name: 'Remove notes.txt' })).toBeVisible();

  await page.getByRole('complementary').getByRole('button', { name: 'New chat' }).click();
  await expect(field).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Remove notes.txt' })).toBeHidden();

  await page.getByRole('link', { name: 'Mock title' }).click();
  await expect(field).toHaveValue('Half a thought');
  await expect(page.getByRole('button', { name: 'Remove notes.txt' })).toBeVisible();
});

test('Up in an empty composer opens the last question, ready to add to', async ({ page }) => {
  await connectMock(page);
  await send(page, 'What is a dialogue');
  await expect(page.getByText(REPLY_END)).toBeVisible();

  await page.getByRole('textbox', { name: composer }).press('ArrowUp');
  await page.keyboard.type(', in Plato?');
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.getByText('What is a dialogue, in Plato?')).toBeVisible();
  await expect(page.getByText(REPLY_END)).toBeVisible();
});
