import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

// Zweiten Faktor zurücksetzen (Kap. 4.2): nur System-Admins. In den Testdaten
// (seed.sql) ist kein zweiter Faktor eingerichtet, die Seite nennt den Grund.
const NILS = '/verwaltung/benutzer/00000000-0000-4000-8000-0000000000c2';

test('System-Admin sieht den Bereich „Zweiter Faktor“', async ({ page }) => {
	await anmelden(page, 'ida');
	expect((await page.goto(NILS))?.status()).toBe(200);
	const karte = page.getByRole('region', { name: 'Zweiter Faktor' });
	await expect(karte).toBeVisible();
	await expect(karte.getByRole('button')).toHaveCount(0);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});

test('Ohne Recht verboten', async ({ page, baseURL }) => {
	await anmelden(page, 'nils');
	const r = await page.request.post(`${NILS}?/zweitenFaktorZuruecksetzen`, {
		headers: { origin: new URL(baseURL!).origin, accept: 'text/html' },
		form: {},
		maxRedirects: 0
	});
	expect(r.status()).toBe(403);
});
