import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

test('Geführte Einrichtung: Schritte, Fortschritt, Springen', async ({ page }) => {
	await anmelden(page, 'ada');
	await page.goto('/verwaltung/system');
	await page.getByRole('link', { name: 'Schritt für Schritt einrichten' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Einrichtung' })).toBeVisible();
	await expect(page.getByText(/Schritt \d+ von \d+/)).toBeVisible();
	await expect(
		page.getByRole('progressbar', { name: 'Fortschritt der Einrichtung' })
	).toBeVisible();
	await keineA11yFehler(page);
	await nichtZuBreit(page);

	// Springen über „Alle Schritte“; die Testdaten haben Abteilungen
	await page.getByText('Alle Schritte').click();
	await page.getByRole('link', { name: /Erste Abteilung/ }).click();
	await expect(page.getByRole('heading', { level: 2, name: 'Erste Abteilung' })).toBeVisible();
	await expect(page.getByText('Erledigt', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Abteilungen öffnen' })).toHaveAttribute(
		'href',
		'/verwaltung/abteilungen'
	);
	await page.getByRole('link', { name: 'Weiter', exact: true }).click();
	await expect(page.getByRole('heading', { level: 2, name: 'Erster Standort' })).toBeVisible();
});

test('Geführte Einrichtung: nur für System-Admins, Schritt nur aus der Liste', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'eine Prüfung genügt');
	for (const wer of ['nils', 'hanna', 'bea', 'rita'] as const) {
		await anmelden(page, wer);
		const r = await page.request.get('/verwaltung/system/einrichtung');
		expect(r.status(), wer).toBe(403);
		expect(await r.text(), wer).not.toContain('Adresse des Intranets');
	}
	await anmelden(page, 'ada');
	// Unsinnige Schrittnummern: kein Fehler, es gilt der erste offene Schritt
	for (const s of ['0', '-1', '999', '1.5', 'abc', '1%0a', '<script>']) {
		const r = await page.request.get(
			`/verwaltung/system/einrichtung?schritt=${encodeURIComponent(s)}`
		);
		expect(r.status(), s).toBe(200);
		expect(await r.text(), s).not.toContain('<script>alert');
	}
	// Die Startseite zeigt den Hinweis nur, solange es keine Abteilung gibt
	await page.goto('/');
	await expect(page.getByText('noch nicht fertig eingerichtet')).toHaveCount(0);
});
