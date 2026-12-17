import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

test('Suche ohne Treffer nennt weitere Wege', async ({ page }) => {
	await anmelden(page, 'nils');
	await page.goto('/suche?q=xyzabc');
	const karte = page.getByRole('status').filter({ hasText: 'Nichts gefunden' });
	await expect(karte.getByRole('link', { name: 'Personen durchsuchen' })).toHaveAttribute(
		'href',
		'/personen?q=xyzabc'
	);
	await expect(karte.getByRole('link')).toHaveCount(4);
	await keineA11yFehler(page);
	await nichtZuBreit(page);
});

test('Redaktion ohne Rolle: die Seite sagt, was fehlt', async ({ page }) => {
	await anmelden(page, 'nils');
	const antwort = await page.goto('/redaktion');
	expect(antwort?.status()).toBe(403);
	await expect(page.getByText('für die Rolle „Redaktion“')).toBeVisible();
	await expect(page.getByText('Verwaltung → Benutzer')).toBeVisible();
	await keineA11yFehler(page);
});

test('Überschrift ohne Hilfe-Knopf im Namen', async ({ page }) => {
	await anmelden(page, 'nils');
	await page.goto('/mediathek');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mediathek');
	await page.goto('/nachrichten');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nachrichten');
});

test('Ruhezeiten: Montag bis Freitag als ein Block, einzeln auf Wunsch', async ({ page }, info) => {
	test.skip(info.project.name !== 'pc', 'verändert die Einstellung von Bea, einmal genügt');
	await anmelden(page, 'bea');
	await page.goto('/konto/benachrichtigungen');
	const ab = page.getByLabel('Montag bis Freitag: Ruhe ab');
	await expect(ab).toBeVisible();
	await expect(page.getByLabel('Dienstag: Ruhe ab')).toHaveCount(0);
	const alt = await ab.inputValue();

	await ab.fill('19:30');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(
		page
			.getByRole('status')
			.filter({ hasText: /gespeichert/i })
			.first()
	).toBeVisible();
	await page.reload();
	await expect(page.getByLabel('Montag bis Freitag: Ruhe ab')).toHaveValue('19:30');

	// Einzeln: alle fünf Tage haben den Wert des Blocks übernommen
	await page.getByRole('button', { name: 'Werktage einzeln einstellen' }).click();
	for (const tag of ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'])
		await expect(page.getByLabel(`${tag}: Ruhe ab`)).toHaveValue('19:30');
	await keineA11yFehler(page);

	// Ein Tag weicht ab: nach dem Speichern bleibt die Einzelansicht
	await page.getByLabel('Freitag: Ruhe ab').fill('16:00');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await page.reload();
	await expect(page.getByLabel('Freitag: Ruhe ab')).toHaveValue('16:00');
	await expect(page.getByLabel('Montag bis Freitag: Ruhe ab')).toHaveCount(0);

	// zurück auf den alten Stand
	await page.getByRole('button', { name: /Montag bis Freitag zusammenfassen/ }).click();
	await page.getByLabel('Montag bis Freitag: Ruhe ab').fill(alt);
	await page.getByRole('button', { name: 'Speichern' }).click();
	await page.reload();
	await expect(page.getByLabel('Montag bis Freitag: Ruhe ab')).toHaveValue(alt);
});

test('Handy: ein Zurück-Weg, „Startseite anpassen“ am Ende', async ({ page }, info) => {
	test.skip(info.project.name !== 'handy', 'nur auf dem Handy');
	await anmelden(page, 'nils');
	await page.goto('/kalender/neu');
	await expect(page.getByRole('link', { name: 'Zurück zu Kalender' })).toBeVisible();
	await expect(page.getByRole('link', { name: '← Kalender' })).toBeHidden();

	await page.goto('/');
	const knopf = page.getByRole('button', { name: 'Startseite anpassen' });
	await expect(knopf).toHaveCount(1);
	const [k, letzte] = await Promise.all([
		knopf.boundingBox(),
		page.locator('main section').last().boundingBox()
	]);
	expect(k!.y).toBeGreaterThan(letzte!.y);
	await knopf.click();
	await expect(page.getByRole('button', { name: /Speichern|Fertig/ }).first()).toBeVisible();
});
