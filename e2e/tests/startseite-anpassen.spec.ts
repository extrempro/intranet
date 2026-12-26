import { expect, test } from '@playwright/test';
import { anmelden, keineA11yFehler, nichtZuBreit } from './helpers';

// „Startseite anpassen“ (Kap. 7): Favoriten sortieren und entfernen. Jeder Knopf
// muss sich an seiner Mitte treffen lassen, auch auf schmalen Handys.

const SEITEN = ['kalender', 'plaene', 'schwarzes-brett', 'rechtliches', 'neuigkeiten'];

test('Startseite anpassen: Knöpfe der Favoriten überdecken sich nicht', async ({ page }, info) => {
	await anmelden(page, 'rita');
	for (const seite of SEITEN) {
		await page.goto(`/${seite}`);
		const stern = page.getByRole('button', { name: /^(Zu den|Aus den) Favoriten/ });
		// Nach einem abgebrochenen Lauf kann der Favorit schon da sein
		if ((await stern.getAttribute('aria-pressed')) === 'false') await stern.click();
		await expect(stern).toHaveAttribute('aria-pressed', 'true');
	}

	await page.goto('/');
	const bereich = page.getByRole('region', { name: /Favoriten/ });
	const kacheln = bereich.getByRole('listitem');
	await expect(kacheln).toHaveCount(SEITEN.length);
	await page.getByRole('button', { name: 'Startseite anpassen' }).click();

	const breiten = info.project.name === 'handy' ? [390, 320] : [page.viewportSize()!.width];
	for (const width of breiten) {
		await page.setViewportSize({ width, height: page.viewportSize()!.height });
		const knoepfe = kacheln.getByRole('button');
		await expect(knoepfe).toHaveCount(SEITEN.length * 3);
		const verdeckt = await knoepfe.evaluateAll((liste) =>
			liste
				.filter((k) => {
					k.scrollIntoView({ block: 'center' });
					const r = k.getBoundingClientRect();
					return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) !== k;
				})
				.map((k) => k.getAttribute('aria-label'))
		);
		expect(verdeckt, `verdeckte Knöpfe bei ${width} px`).toEqual([]);
		await nichtZuBreit(page);
	}
	await keineA11yFehler(page);

	const namen = () => kacheln.locator('strong').allInnerTexts();
	const [erster, zweiter, ...rest] = await namen();
	await bereich.getByRole('button', { name: `${erster} nach rechts` }).click();
	expect(await namen()).toEqual([zweiter, erster, ...rest]);
	await bereich.getByRole('button', { name: `${zweiter} entfernen` }).click();
	await page.getByRole('button', { name: 'Fertig' }).click();
	await expect(
		page.getByRole('status').filter({ hasText: 'Deine Startseite ist gespeichert.' })
	).toBeVisible();
	expect(await namen()).toEqual([erster, ...rest]);

	// Aufräumen: Die Testdaten gelten für alle Geräteprofile
	await page.getByRole('button', { name: 'Startseite anpassen' }).click();
	for (const name of [erster, ...rest])
		await bereich.getByRole('button', { name: `${name} entfernen` }).click();
	await page.getByRole('button', { name: 'Fertig' }).click();
	await expect(bereich.getByText('Noch keine Favoriten.')).toBeVisible();
});
