import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

// Neue Wiederherstellungscodes (Kap. 4.2): Nils hat seine Anmeldung nicht bestätigt (seed.sql).
test('Neue Codes: erst mit dem zweiten Faktor bestätigen', async ({ page }) => {
	await anmelden(page, 'nils');
	expect((await page.goto('/konto/sicherheit'))?.status()).toBe(200);
	await page.getByLabel('Zur Bestätigung dein Passwort').fill('irgendein-Testpasswort');
	await page.getByRole('button', { name: 'Neue Codes erzeugen' }).click();
	const dialog = page.getByRole('dialog', { name: 'Anmeldung bestätigen' });
	await expect(dialog).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await dialog.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByText('Deine neuen Codes')).toHaveCount(0);
	// Die Eingabe bleibt erhalten
	await expect(page.getByLabel('Zur Bestätigung dein Passwort')).toHaveValue(
		'irgendein-Testpasswort'
	);
});
