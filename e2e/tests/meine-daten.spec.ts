import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

// Meine Daten herunterladen (Kap. 12, 15). Nils hat seine Anmeldung nicht
// bestätigt, Ida (System-Admin) schon (seed.sql).
const NILS = '00000000-0000-4000-8000-0000000000c2';

test('Meine Daten: ohne Bestätigung erst bestätigen', async ({ page }) => {
	await anmelden(page, 'nils');
	expect((await page.goto('/konto/daten'))?.status()).toBe(200);
	await expect(page.getByRole('heading', { level: 1, name: 'Meine Daten' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Anmeldung bestätigen' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Daten herunterladen' })).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	// Direkter Aufruf ohne Bestätigung führt zur Bestätigung
	const r = await page.request.get('/konto/daten/export', { maxRedirects: 0 });
	expect(r.status()).toBe(303);
	expect(r.headers()['location']).toBe('/bestaetigen?ziel=/konto/daten');
});

test('Meine Daten: Herunterladen nach Bestätigung', async ({ page }) => {
	await anmelden(page, 'ida');
	await page.goto('/konto');
	await page.getByRole('link', { name: 'Meine Daten herunterladen' }).click();
	await expect(page).toHaveURL(/\/konto\/daten$/);
	await keineA11yFehler(page);
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('link', { name: 'Daten herunterladen' }).click()
	]);
	expect(download.suggestedFilename()).toMatch(/^meine-daten-\d{4}-\d{2}-\d{2}\.zip$/);
});

test('Auskunft durch System-Admin', async ({ page }) => {
	await anmelden(page, 'ida');
	expect((await page.goto(`/verwaltung/benutzer/${NILS}`))?.status()).toBe(200);
	const karte = page.getByRole('region', { name: 'Auskunft' });
	await expect(karte).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		karte.getByRole('link', { name: 'Daten herunterladen' }).click()
	]);
	expect(download.suggestedFilename()).toMatch(/^meine-daten-.*\.zip$/);
});

test('Auskunft: ohne Recht verboten', async ({ page }) => {
	await anmelden(page, 'nils');
	const r = await page.request.get(`/verwaltung/benutzer/${NILS}/daten`, { maxRedirects: 0 });
	expect(r.status()).toBe(403);
});
