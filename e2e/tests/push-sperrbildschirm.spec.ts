import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

// Konto → Benachrichtigungen: Schalter „Titel in Push-Nachrichten zeigen“ (Kap. 11.1)
test('Push auf dem Sperrbildschirm: Schalter speichern', async ({ page }) => {
	await anmelden(page, 'nils');
	expect((await page.goto('/konto/benachrichtigungen'))?.status()).toBe(200);
	const karte = page.getByRole('region', { name: /^Push auf dem Sperrbildschirm/ });
	const schalter = karte.getByRole('switch', { name: 'Titel in Push-Nachrichten zeigen' });
	await expect(schalter).toBeChecked();
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	await schalter.uncheck();
	await page.getByRole('button', { name: 'Speichern', exact: true }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Gespeichert' })).toBeVisible();
	await page.reload();
	await expect(
		page
			.getByRole('region', { name: /^Push auf dem Sperrbildschirm/ })
			.getByRole('switch', { name: 'Titel in Push-Nachrichten zeigen' })
	).not.toBeChecked();

	// Zurück auf den Standard
	await page.getByRole('switch', { name: 'Titel in Push-Nachrichten zeigen' }).check();
	await page.getByRole('button', { name: 'Speichern', exact: true }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Gespeichert' })).toBeVisible();
});
