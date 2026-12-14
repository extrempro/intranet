import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

// Verwaltung → System: Überwachung und Alarm (Kap. 14.2). Ida ist System-Admin
// mit bestätigter Anmeldung (seed.sql), Nils hat kein Recht.

test('Überwachung und Alarm: Zustand, Adresse prüfen und speichern', async ({ page }) => {
	await anmelden(page, 'ida');
	expect((await page.goto('/verwaltung/system'))?.status()).toBe(200);
	const karte = page.getByRole('region', { name: /^Überwachung und Alarm/ });
	await expect(karte).toBeVisible();
	await expect(karte.getByText('Datenbank:')).toBeVisible();
	await expect(karte.getByText(/Abfrage für einen Monitor/)).toContainText('aus');
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	const feld = karte.getByLabel('Alarm-Adresse');
	// Ungültig: Fehler sichtbar, Eingabe bleibt
	await feld.fill('keine-adresse');
	await feld.evaluate((el: HTMLInputElement) => (el.type = 'text')); // Browserprüfung umgehen
	await karte.getByRole('button', { name: 'Speichern' }).click();
	await expect(karte.getByRole('alert')).toContainText('gültige E-Mail-Adresse');
	await expect(feld).toHaveValue('keine-adresse');

	// Gültig: gespeichert, Test-Mail-Knopf erscheint
	await feld.fill('it@example.com');
	await karte.getByRole('button', { name: 'Speichern' }).click();
	await expect(karte.getByRole('status')).toHaveText('Gespeichert.');
	await page.reload();
	await expect(karte.getByLabel('Alarm-Adresse')).toHaveValue('it@example.com');
	await expect(karte.getByRole('button', { name: 'Test-Mail senden' })).toBeVisible();
	await keineA11yFehler(page);

	// Wieder leeren (Standard)
	await karte.getByLabel('Alarm-Adresse').fill('');
	await karte.getByRole('button', { name: 'Speichern' }).click();
	await expect(karte.getByRole('status')).toHaveText('Gespeichert.');
	await expect(karte.getByRole('button', { name: 'Test-Mail senden' })).toHaveCount(0);
});

test('Überwachung und Alarm: ohne Recht keine Seite', async ({ page }) => {
	await anmelden(page, 'nils');
	expect((await page.goto('/verwaltung/system'))?.status()).toBe(403);
});
