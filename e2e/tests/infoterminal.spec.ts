import { expect, test, type Page } from '@playwright/test';
import { anmelden, freigeben, keineA11yFehler, nichtZuBreit } from './helpers';

/** Kleinstes gültiges PDF mit einer leeren Seite */
const PDF = Buffer.from(
	'%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n'
);
const tag = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);

async function geraetAnlegen(page: Page, name: string): Promise<string> {
	await page.goto('/verwaltung/infoterminals');
	await page.getByRole('button', { name: 'Infoterminal anlegen' }).click();
	await page.getByLabel('Mandant').selectOption({ label: 'Beispielhaus' });
	await page.getByLabel('Name').fill(name);
	await page.getByRole('combobox', { name: 'Standort' }).selectOption({ label: 'Kantine Haus A' });
	await nichtZuBreit(page);
	await keineA11yFehler(page);
	await page.getByRole('button', { name: 'Anlegen und Code zeigen' }).click();
	const code = page.locator('.code');
	await expect(code).toHaveText(/^[2-9A-Z]{5}-[2-9A-Z]{5}$/);
	return (await code.textContent())!.trim();
}

async function beitragAnlegen(page: Page, titel: string, amTerminal: boolean): Promise<string> {
	await page.goto('/neuigkeiten/neu');
	await page.getByLabel('Titel').fill(titel);
	await page.getByRole('textbox', { name: 'Text' }).click();
	await page.keyboard.type('Alle sind willkommen.');
	const haken = page.getByRole('checkbox', { name: 'Am Infoterminal zeigen' });
	await expect(haken).not.toBeChecked();
	if (amTerminal) await haken.check();
	await freigeben(page);
	await expect(page).toHaveURL(/\/neuigkeiten\/[0-9a-f-]{36}$/);
	return page.url().split('/').pop()!;
}

test('Infoterminal: koppeln, nur Freigegebenes zeigen, keine Anmeldung am Gerät, entfernen', async ({
	page,
	browser
}, info) => {
	// Viele Schritte an zwei Browsern
	test.slow();
	const kennung = `${info.project.name} ${Date.now()}`;
	const name = `Eingang ${kennung}`;
	await anmelden(page, 'ida');
	const code = await geraetAnlegen(page, name);

	// Plan mit Haken; Beitrag einmal mit und einmal ohne Haken
	const kbb = '00000000-0000-4000-8000-0000000000a2';
	await page.goto(`/plaene/neu?kbb=${kbb}`);
	await page.getByLabel('Titel').fill(`Woche ${kennung}`);
	await page.getByLabel('Gültig ab').fill(tag(0));
	await page.getByLabel('Gültig bis').fill(tag(5));
	const datei = { name: 'plan.pdf', mimeType: 'application/pdf', buffer: PDF };
	await page.getByLabel('PDF-Datei').setInputFiles(datei);
	await page.getByRole('checkbox', { name: /Am Infoterminal zeigen/ }).check();
	await keineA11yFehler(page);
	await page.getByRole('button', { name: 'Hochladen' }).click();
	await expect(page.getByRole('heading', { level: 1, name: `Woche ${kennung}` })).toBeVisible();
	await expect(page.getByText('am Infoterminal')).toBeVisible();
	const planAdresse = page.url();

	await page.context().clearCookies();
	await anmelden(page, 'ada');
	const beitraege: string[] = [];
	beitraege.push(await beitragAnlegen(page, `Tag der offenen Tür ${kennung}`, true));
	beitraege.push(await beitragAnlegen(page, `Nur drinnen ${kennung}`, false));

	// Das Gerät: eigener Browser ohne Anmeldung
	const kontext = await browser.newContext({ ...info.project.use });
	const t = await kontext.newPage();
	await t.goto('/terminal');
	await expect(t).toHaveURL(/\/terminal\/koppeln$/);
	await keineA11yFehler(t);
	// Nur einmal je Lauf: Die Bremse erlaubt zehn Versuche in zehn Minuten je Adresse
	if (info.project.name === 'pc') {
		await t.getByLabel('Kopplungscode').fill('AAAAA-AAAAA');
		await t.getByRole('button', { name: 'Koppeln' }).click();
		await expect(t.getByRole('alert')).toContainText('passt nicht');
	}
	await t.getByLabel('Kopplungscode').fill(code);
	await t.getByRole('button', { name: 'Koppeln' }).click();
	await expect(t).toHaveURL(/\/terminal$/);
	await expect(t.getByText(`Tag der offenen Tür ${kennung}`)).toBeVisible();
	await expect(t.getByText(`Nur drinnen ${kennung}`)).toHaveCount(0);
	await nichtZuBreit(t);
	await keineA11yFehler(t);
	await info.attach('terminal', { body: await t.screenshot({ fullPage: true }) });

	await t.getByRole('link', { name: `Tag der offenen Tür ${kennung}` }).click();
	await expect(t.getByRole('heading', { level: 1 })).toContainText('Tag der offenen Tür');
	await expect(t.getByRole('img', { name: /QR-Code/ })).toBeVisible();
	await nichtZuBreit(t);
	await keineA11yFehler(t);
	await t.getByRole('link', { name: 'Zur Übersicht' }).click();
	await t.getByRole('link', { name: `Woche ${kennung}` }).click();
	await expect(t.getByRole('img', { name: /Seite 1 von 1/ })).toBeVisible();
	await nichtZuBreit(t);
	await keineA11yFehler(t);

	await t.getByRole('link', { name: 'Zur Übersicht' }).click();
	await t.getByRole('link', { name: 'Führung durch das Lager' }).click();
	await expect(t.getByText('Foyer')).toBeVisible();
	await nichtZuBreit(t);
	await keineA11yFehler(t);
	await t.getByRole('link', { name: 'Zur Übersicht' }).click();
	await t.getByRole('link', { name: 'Speiseplan und Zeiten' }).click();
	await expect(t.getByRole('heading', { level: 1, name: 'Kantine Haus A' })).toBeVisible();
	await expect(t.getByText('08:00–15:00')).toBeVisible();
	await nichtZuBreit(t);
	await keineA11yFehler(t);

	// Nicht freigegeben: 404; alles außerhalb des Terminals und Anmelden: zurück bzw. 403
	expect((await t.goto(`/terminal/beitraege/${beitraege[1]}`))?.status()).toBe(404);
	for (const pfad of ['/', '/anmelden', `/neuigkeiten/${beitraege[0]}`, '/personen']) {
		await t.goto(pfad);
		await expect(t, pfad).toHaveURL(/\/terminal$/);
	}
	const herkunft = new URL(t.url()).origin;
	const post = await kontext.request.post('/anmelden', {
		headers: { origin: herkunft },
		form: { email: 'x@example.com' },
		maxRedirects: 0
	});
	expect(post.status()).toBe(403);

	// Neue Fassung des Plans: Haken gilt erst nach erneutem Setzen
	await page.context().clearCookies();
	await anmelden(page, 'ida');
	await page.goto(planAdresse);
	await page.getByRole('button', { name: 'Neue Fassung hochladen' }).click();
	const haken = page.getByRole('checkbox', { name: /Am Infoterminal zeigen/ });
	await expect(haken).toBeChecked();
	await page.getByLabel('Neue Fassung (PDF').setInputFiles(datei);
	await expect(haken).not.toBeChecked();
	await page.getByRole('button', { name: 'Speichern', exact: true }).click();
	await expect(page.getByText('Neue Fassung gespeichert.').first()).toBeVisible();
	await t.goto('/terminal');
	await expect(t.getByText(`Woche ${kennung}`)).toHaveCount(0);

	// Entfernen sperrt sofort, danach gilt wieder die normale Anmeldung
	await page.goto('/verwaltung/infoterminals');
	await page.getByRole('button', { name: `${name} entfernen` }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Entfernen' }).click();
	await expect(page.getByText('zeigt nichts mehr an').first()).toBeVisible();
	await t.goto('/terminal');
	await expect(t).toHaveURL(/\/terminal\/koppeln$/);
	await t.goto('/neuigkeiten');
	await expect(t).toHaveURL(/\/anmelden/);
	await kontext.close();
});

test('Infoterminal: Rückkehr zur Übersicht mit Vorwarnung', async ({ page, browser }, info) => {
	await anmelden(page, 'ida');
	const kennung = `${info.project.name} ${Date.now()}`;
	const code = await geraetAnlegen(page, `Ruhe ${kennung}`);
	await page.context().clearCookies();
	await anmelden(page, 'ada');
	await beitragAnlegen(page, `Aushang ${kennung}`, true);
	const kontext = await browser.newContext({ ...info.project.use });
	const t = await kontext.newPage();
	await t.clock.install();
	await t.goto('/terminal/koppeln');
	await t.getByLabel('Kopplungscode').fill(code);
	await t.getByRole('button', { name: 'Koppeln' }).click();
	await expect(t).toHaveURL(/\/terminal$/);
	await t.getByRole('link', { name: `Aushang ${kennung}` }).click();
	await expect(t).toHaveURL(/\/terminal\/beitraege\//);
	await t.clock.runFor(95_000);
	await t.getByRole('button', { name: 'Weiterlesen' }).click();
	await expect(t.getByRole('button', { name: 'Weiterlesen' })).toHaveCount(0);
	await t.clock.runFor(125_000);
	await expect(t).toHaveURL(/\/terminal$/);
	await kontext.close();
});

test('Infoterminals verwalten: nur mit Admin-Recht', async ({ page }) => {
	await anmelden(page, 'nils');
	expect((await page.goto('/verwaltung/infoterminals'))?.status()).toBe(403);
	const r = await page.request.post('/verwaltung/infoterminals?/anlegen', {
		headers: { origin: new URL(page.url()).origin },
		form: { name: 'Fremd' }
	});
	expect(r.status()).toBe(403);
	// Angemeldet lässt sich der eigene Browser nicht koppeln
	await page.goto('/terminal/koppeln');
	await expect(page.getByText('Melde dich zuerst ab')).toBeVisible();
	await expect(page.getByLabel('Kopplungscode')).toHaveCount(0);
});
