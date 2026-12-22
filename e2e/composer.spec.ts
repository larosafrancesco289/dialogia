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

test('Escape after Up goes back to the composer; after a click on Edit, to that button', async ({
  page,
}) => {
  await connectMock(page);
  await send(page, 'What is a dialogue');
  await expect(page.getByText(REPLY_END)).toBeVisible();
  const field = page.getByRole('textbox', { name: composer });
  const editor = page.locator('[data-mid] textarea');

  await field.press('ArrowUp');
  await expect(editor).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);
  await expect(field).toBeFocused();

  const edit = page.getByRole('button', { name: 'Edit message' });
  await edit.focus();
  await page.keyboard.press('Enter');
  await expect(editor).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
});

test('Enter that confirms a Japanese or Chinese word sends nothing', async ({ page }) => {
  await connectMock(page);
  const field = page.getByRole('textbox', { name: composer });
  await field.fill('にほん');
  // Chrome says the word is still being composed; Safari ends it first and says 229.
  for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
    await field.evaluate(
      (box, composing) =>
        box.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            bubbles: true,
            cancelable: true,
            ...composing,
          }),
        ),
      composing,
    );
  }
  await expect(field).toHaveValue('にほん');
  await expect(page.locator('[data-mid]')).toHaveCount(0);
  await field.press('Enter');
  await expect(page.locator('[data-mid]').first()).toContainText('にほん');
});

test.describe('when the browser refuses to save', () => {
  test.use({ expectedError: /./ });
  const refuse = () => {
    const full = () => {
      throw new DOMException('The disk is full', 'QuotaExceededError');
    };
    Object.assign(IDBObjectStore.prototype, { put: full, add: full });
  };

  test('a first message that cannot get a chat stays in the composer, and it is said', async ({
    page,
  }) => {
    await connectMock(page);
    await page.evaluate(refuse);
    await send(page, 'Hello there');
    await expect(page.getByText('The message could not be sent.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: composer })).toHaveValue('Hello there');
  });

  test('a command whose setting cannot be saved comes back, and it is said', async ({ page }) => {
    await connectMock(page);
    await send(page, 'Hello there');
    await expect(page.getByText(REPLY_END)).toBeVisible();
    await page.evaluate(refuse);
    const field = page.getByRole('textbox', { name: composer });
    await field.fill('/search on');
    await field.press('Enter');
    await expect(page.getByText('Settings could not be saved.')).toBeVisible();
    await expect(field).toHaveValue('/search on');
  });
});
