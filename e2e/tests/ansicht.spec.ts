import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler } from './helpers';

const NILS = '00000000-0000-4000-8000-0000000000c2';

// Ändert Idas Sitzung: nur in einem Projekt, damit sich die Läufe nicht stören
test('Ansicht als …: Band, nur lesen, persönliche Bereiche gesperrt, Beenden', async ({
	page
}, info) => {
	test.skip(info.project.name !== 'pc', 'verändert die gemeinsame Sitzung von Ida');
	await anmelden(page, 'ida');
	await page.goto(`/verwaltung/benutzer/${NILS}`);
	await expect(page.getByRole('heading', { name: 'Rechte prüfen' })).toBeVisible();
	await page.getByRole('button', { name: 'Ansicht als Nils Normal' }).click();

	const band = page.getByRole('region', { name: 'Ansicht als Nils Normal' });
	await expect(band).toContainText('Du siehst das Intranet als Nils Normal');
	await expect(band).toContainText('nur lesen');
	await expect(page).toHaveURL(/\/$/);
	await keineA11yFehler(page);
	// Verwaltung gibt es für Nils nicht
	await expect(page.getByRole('link', { name: 'Verwaltung' })).toHaveCount(0);

	// Persönliche Bereiche gesperrt
	await page.goto('/nachrichten');
	await expect(page).toHaveURL(/\/ansicht\?gesperrt=/);
	await expect(page.getByText('Persönlicher Bereich')).toBeVisible();
	// Auch wenn die Adresse dieselbe Seite kodiert anspricht
	for (const pfad of [
		'/%6eachrichten',
		'/%6bonto/sicherheit',
		'/%62enachrichtigungen',
		'/%6bonto/daten'
	]) {
		const r = await page.request.get(pfad, { maxRedirects: 0 });
		expect(r.status(), pfad).toBe(303);
		expect(r.headers()['location'], pfad).toMatch(/^\/ansicht\?gesperrt=/);
	}

	// Ändern geht nicht, auch nicht direkt gegen den Server
	const antwort = await page.request.post('/neuigkeiten/neu?/speichern', {
		headers: { origin: new URL(page.url()).origin, 'x-sveltekit-action': 'true' },
		form: { titel: 'Darf nicht' }
	});
	const ergebnis = await antwort.json();
	expect(ergebnis).toMatchObject({ type: 'failure', status: 403 });
	expect(ergebnis.data).toContain('kannst du nichts ändern');

	// Beenden: zurück zur Person in der Verwaltung, ohne Band
	await band.getByRole('button', { name: 'Beenden' }).click();
	await expect(page).toHaveURL(new RegExp(`/verwaltung/benutzer/${NILS}$`));
	await expect(page.getByRole('region', { name: /Ansicht als/ })).toHaveCount(0);
	await expect(page.getByRole('heading', { level: 1, name: 'Nils Normal' })).toBeVisible();
});

test('Ansicht als …: kein Knopf für andere System-Admins', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'eine Prüfung genügt');
	await anmelden(page, 'ada');
	await page.goto('/verwaltung/benutzer/00000000-0000-4000-8000-0000000000c6');
	await expect(page.getByText('Für andere System-Admins gibt es keine Ansicht.')).toBeVisible();
	await expect(page.getByRole('button', { name: /Ansicht als/ })).toHaveCount(0);
});
