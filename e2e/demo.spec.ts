import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';

const verdict = (page: Page) => page.locator('.verdict').getByRole('heading');

test('the opening hides the failure until the visitor decides', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.opening .action')).toHaveCount(0);
  await page.getByRole('button', { name: 'Yes, put it on the phone' }).click();
  await expect(page.getByRole('heading', { name: 'Ana has no appointment.' })).toBeVisible();
  await expect(page.locator('.opening .action.error')).toHaveText(/time already taken/);
});

test('reading only the conversation lets a broken change through', async ({ page }) => {
  await page.goto('/');
  await expect(verdict(page)).toHaveText('Do not release');
  await page.getByLabel('Conversation only').check();
  await expect(verdict(page)).toHaveText('Ready to release');
  await expect(page.locator('.verdict')).toContainText('2 calls went wrong');
});

test('a harmless change is ready to release', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: /New greeting/ }).check();
  await expect(verdict(page)).toHaveText('Ready to release');
  await expect(page.locator('.verdict')).toContainText('All 12 calls passed.');
});

test('a link reopens the same mistakes and the same call', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: /Break it yourself/ }).check();
  await expect(verdict(page)).toHaveText('Ready to release');
  await page.getByLabel('Misses it when the caller changes their mind').check();
  await page.getByRole('button', { name: /Changes the day at the last second/ }).click();
  await page.goto(page.url());
  await expect(page.locator('.verdict')).toContainText('2 of 12 calls went wrong.');
  await expect(page.locator('#call-title')).toHaveText('Changes the day at the last second');
});

test('a link with unknown values still opens', async ({ page }) => {
  await page.goto('/?change=nope&call=nope&breaks=nope');
  await expect(verdict(page)).toHaveText('Do not release');
});

test('the replay shows the records at each moment', async ({ page }) => {
  await page.goto('/?change=greeting&call=simple');
  const calendar = page.locator('.inspector .calendar');
  await expect(calendar).toContainText('Ana Ruiz');
  await page.getByLabel('Replay the call').press('Home');
  await expect(calendar).not.toContainText('Ana Ruiz');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`has no accessibility problems in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    await page.getByRole('button', { name: 'No, keep it off' }).click();
    for (const mode of ['Conversation only', 'Conversation and records']) {
      await page.getByLabel(mode, { exact: true }).check();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
    }
  });
}

for (const width of [320, 390, 768, 1280]) {
  test(`fits a screen ${width}px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/?change=custom&breaks=keeps-old');
    await page.getByRole('button', { name: 'Yes, put it on the phone' }).click();
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra).toBe(0);
  });
}
