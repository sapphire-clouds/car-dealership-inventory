import { expect, test } from '@playwright/test';

test('API is healthy through the web server', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ status: 'ok' });
});

test('add a vehicle, restock it, sell one and see both on the timeline', async ({
  page,
}, testInfo) => {
  // Unique per run and project so repeated runs never hit the duplicate-vehicle rule.
  const model = `Smoke ${testInfo.project.name} ${Date.now()}`;

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Inventory' })
    .click();
  await page.getByRole('button', { name: 'Add vehicle' }).click();
  const form = page.getByRole('dialog', { name: 'Add vehicle' });
  await form.getByLabel('Make').fill('Mazda');
  await form.getByLabel('Model').fill(model);
  await form.getByLabel('Year').fill('2025');
  await form.getByLabel('Price ($)').fill('31,250');
  await form.getByLabel('Initial quantity').fill('0');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/Vehicle added/)).toBeVisible();

  await page.getByRole('searchbox', { name: 'Search vehicles' }).fill(model);
  await expect(page).toHaveURL(/q=Smoke/);
  const label = `2025 Mazda ${model}`;
  await expect(page.getByText('Out of stock')).toBeVisible();
  await expect(page.getByRole('button', { name: `Purchase ${label}` })).toBeDisabled();

  await page.getByRole('button', { name: `Restock ${label}` }).click();
  const delivery = page.getByRole('dialog', { name: 'Restock vehicle' });
  await delivery.getByLabel('Quantity').fill('3');
  await delivery.getByLabel('Unit cost ($)').fill('27,500');
  await delivery.getByLabel('Supplier').fill('Mazda North America');
  await delivery.getByRole('button', { name: 'Confirm restock' }).click();
  await expect(page.getByText(/Restock recorded/)).toBeVisible();
  await expect(page.getByText('In stock (3)')).toBeVisible();

  await page.getByRole('button', { name: `Purchase ${label}` }).click();
  const sale = page.getByRole('dialog', { name: 'Record purchase' });
  await sale.getByLabel('Customer name').fill('Smoke Test');
  await sale.getByLabel('Customer email').fill('smoke@example.com');
  await expect(sale.getByTestId('purchase-total')).toHaveText('$31,250.00');
  await sale.getByRole('button', { name: 'Confirm purchase' }).click();
  await expect(page.getByText(/Purchase recorded/)).toBeVisible();
  await expect(page.getByText('Low stock (2)')).toBeVisible();

  await page.getByRole('link', { name: label }).click();
  await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible();
  const timeline = page.getByRole('list', { name: 'Stock movements' });
  await expect(timeline.getByRole('listitem')).toHaveCount(2);
  await expect(timeline.getByRole('listitem').first()).toContainText('Restock #');
  await expect(timeline.getByRole('listitem').last()).toContainText('Purchase #');
});
