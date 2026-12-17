import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

// Mehr Platz auf dem Handy (Kap. 6, 7, 12): Titel wechselt die Unterseite,
// Rückmeldung im Konto, Benachrichtigungen auf eigener Seite.

test('Handy: Titel in der Kopfleiste öffnet die Unterseiten', async ({ page }, info) => {
	test.skip(info.project.name !== 'handy', 'nur auf dem Handy');
	await anmelden(page, 'nils');
	await page.goto('/neuigkeiten');
	const titel = page.getByRole('button', { name: /Neuigkeiten, Seite in Aktuelles wechseln/ });
	await expect(titel).toBeVisible();
	await expect(titel).toHaveAttribute('aria-expanded', 'false');
	await titel.click();
	await expect(titel).toHaveAttribute('aria-expanded', 'true');
	await keineA11yFehler(page);
	await nichtZuBreit(page);
	await page.locator('#unterseiten').getByRole('link', { name: 'Kalender' }).click();
	await expect(page).toHaveURL(/\/kalender$/);
	await expect(page.locator('#unterseiten')).toHaveCount(0);
	// Rückmeldung steht nicht mehr in der Kopfleiste, sondern im Konto
	await expect(
		page.locator('header').getByRole('link', { name: 'Rückmeldung geben' })
	).toBeHidden();
});

test('Konto: Einstieg zu Benachrichtigungen und Rückmeldung', async ({ page }) => {
	await anmelden(page, 'nils');
	await page.goto('/konto');
	await expect(page.getByRole('heading', { name: 'Was du bekommst' })).toHaveCount(0);
	await expect(
		page.getByRole('main').getByRole('link', { name: 'Rückmeldung geben' })
	).toBeVisible();
	await keineA11yFehler(page);
	await page.getByRole('link', { name: /Benachrichtigungen einstellen/ }).click();
	await expect(page).toHaveURL(/\/konto\/benachrichtigungen$/);
	// Speichern bleibt sichtbar, sobald die Einstellungen zu sehen sind
	await page.getByRole('heading', { name: 'Was du bekommst' }).scrollIntoViewIfNeeded();
	await expect(page.getByRole('button', { name: 'Speichern', exact: true })).toBeInViewport();
	await nichtZuBreit(page);
});

test('Startseite: leere Favoriten stehen hinter „Für dich“', async ({ page }) => {
	await anmelden(page, 'bea');
	await page.goto('/');
	// Reihenfolge, wie sie zu sehen ist (auf dem Handy sortiert das Layout per CSS um)
	const reihenfolge = await page.evaluate(() =>
		[...document.querySelectorAll('main h2')]
			.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
			.map((h) => h.textContent?.trim() ?? '')
	);
	const fav = reihenfolge.findIndex((t) => t.startsWith('Favoriten'));
	const neu = reihenfolge.findIndex((t) => t.startsWith('Neuigkeiten') || t.startsWith('Für dich'));
	expect(fav).toBeGreaterThan(-1);
	if (neu > -1) expect(fav).toBeGreaterThan(neu);
});
