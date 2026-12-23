import { test, expect, connectMock, REPLY_END, send } from './fixtures';
import { allowTools } from './lesson';

test('Learn on a model that cannot use tools says so and offers a way out', async ({ page }) => {
  // A server starts with every capability off, tools included.
  await connectMock(page);
  await page.getByRole('button', { name: 'Learn', exact: true }).click();

  const notice = page.getByText(/cannot use tools, so in Learn it can only chat/);
  await expect(notice).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose another model' })).toBeVisible();

  // The composer names the model a lesson would really use, and is a control.
  const tutorModel = page.getByRole('button', { name: /^Tutor model: mock-/ });
  await expect(tutorModel).toBeVisible();

  await page.getByRole('button', { name: 'Turn on Tools in Settings' }).click();
  await expect(page.getByRole('tab', { name: 'Connections', selected: true })).toBeVisible();
});

test('Chat says nothing about tools', async ({ page }) => {
  await connectMock(page);
  await expect(page.getByText(/cannot use tools/)).toHaveCount(0);
});

test('Learn after an earlier chat starts on one’s own server, asking for no key', async ({
  page,
}) => {
  await connectMock(page);
  await send(page, 'Hello');
  await expect(page.getByRole('main').getByText(REPLY_END)).toBeVisible();
  await allowTools(page);

  await page.getByRole('button', { name: 'New chat', exact: true }).click();
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await send(page, 'Teach me linear equations');
  await expect(page.getByRole('main').getByText('When is the test?')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Connect a model' })).toHaveCount(0);
});
