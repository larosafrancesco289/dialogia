import { test, expect } from './fixtures';

test.use({ expectedError: /Failed to load resource/ });

test('a server address that does not answer is said in the box, with what to check, and never saved', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Other ways to connect' }).click();
  await page.getByRole('button', { name: /Your own server/ }).click();
  // Nothing listens there; the connection is refused at once.
  await page.getByRole('textbox', { name: 'Server address' }).fill('http://localhost:4397/v1');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Could not reach that address.');
  // The browser cannot tell a stopped server from one that refuses this page.
  await expect(alert).toContainText('OLLAMA_ORIGINS');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'First, connect a model' })).toBeVisible();
});

test('one-click server presets pre-fill name and address in Settings > Connections', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open settings' }).click();
  const panel = page.getByRole('tabpanel', { name: 'Connections' });
  await expect(panel).toBeVisible();

  await panel.getByRole('button', { name: 'Fill in Ollama' }).click();
  await expect(panel.getByRole('textbox', { name: 'Server name' })).toHaveValue('Ollama');
  await expect(panel.getByRole('textbox', { name: 'Server address' })).toHaveValue(
    'http://localhost:11434/v1',
  );
  await expect(panel.getByRole('textbox', { name: 'Server address' })).toBeFocused();

  await panel.getByRole('button', { name: 'Fill in LM Studio' }).click();
  await expect(panel.getByRole('textbox', { name: 'Server name' })).toHaveValue('LM Studio');
  await expect(panel.getByRole('textbox', { name: 'Server address' })).toHaveValue(
    'http://localhost:1234/v1',
  );
});
