import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

// Weitere Mandanten: derselbe Knopf „Filter“ wie im Kalender
for (const pfad of ['/schwarzes-brett', '/hinter-den-kulissen']) {
	test(`Filter für weitere Mandanten: ${pfad}`, async ({ page }) => {
		await anmelden(page, 'nils');
		await page.goto(pfad);
		const filter = page.locator('details[data-tour="filter"]');
		await expect(filter.locator('summary')).not.toContainText('·');
		await filter.locator('summary').click();
		await keineA11yFehler(page);
		await nichtZuBreit(page);

		const mandant = filter.locator('input[name="aus"]:not([disabled])').first();
		await mandant.check();
		await filter.getByRole('button', { name: 'Übernehmen' }).click();
		await expect(filter.locator('summary')).toContainText('Filter · 1');

		// zurücksetzen, damit andere Tests denselben Stand vorfinden
		await filter.locator('summary').click();
		await mandant.uncheck();
		await filter.getByRole('button', { name: 'Übernehmen' }).click();
		await expect(filter.locator('summary')).not.toContainText('·');
	});
}
