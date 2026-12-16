import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

// Kalender: ein Knopf „Filter“ für Quelle und weitere Mandanten, ein „Übernehmen“ für beides
test('Filter im Kalender: Quelle und Mandanten mit einem Knopf', async ({ page }) => {
	await anmelden(page, 'nils');
	await page.goto('/kalender');
	const filter = page.locator('details[data-tour="filter"]');
	await filter.locator('summary').click();
	await expect(filter.getByRole('button', { name: 'Übernehmen' })).toHaveCount(1);
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	const mandant = filter.locator('input[name="aus"]:not([disabled])').first();
	await filter.getByLabel('Hubs').uncheck();
	await mandant.check();
	await filter.getByRole('button', { name: 'Übernehmen' }).click();

	await expect(page).toHaveURL(/\/kalender\?quelle=einheit$/);
	await expect(filter.locator('summary')).toContainText('Filter · 2');
	await filter.locator('summary').click();
	await expect(mandant).toBeChecked();
	await expect(filter.getByLabel('Hubs')).not.toBeChecked();

	// zurücksetzen, damit andere Tests denselben Stand vorfinden
	await filter.getByLabel('Hubs').check();
	await mandant.uncheck();
	await filter.getByRole('button', { name: 'Übernehmen' }).click();
	await expect(page).toHaveURL(/\/kalender$/);
	await expect(filter.locator('summary')).not.toContainText('·');
});

test('Rücksprung nach dem Filtern bleibt im Kalender', async ({ page }) => {
	await anmelden(page, 'nils');
	await page.goto('/kalender');
	const r = await page.request.post('/kalender?/filter', {
		form: { zurueck: '//evil.example/?q=x', quelle: 'hub' },
		headers: { origin: new URL(page.url()).origin, accept: 'text/html' },
		maxRedirects: 0
	});
	expect(r.status()).toBe(303);
	expect(r.headers()['location']).toBe('/kalender?quelle=hub');
});
