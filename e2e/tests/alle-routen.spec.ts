import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, request, test } from '@playwright/test';

/**
 * Jede Route als Fremder (ohne Anmeldung) aufrufen: Neue Routen sind automatisch
 * dabei. Erwartet: Weiterleitung zur Anmeldung oder 401/403/404 – nie Inhalt,
 * nie ein Serverfehler. Öffentliche Routen stehen unten mit Grund.
 */
const ROUTES = fileURLToPath(new URL('../../src/routes', import.meta.url));

/** Ohne Anmeldung erreichbar, mit Grund. Hier dürfen sie antworten, aber nie mit 5xx. */
const OEFFENTLICH: [RegExp, string][] = [
	[/^\/anmelden(\/|$)/, 'Anmeldung'],
	[/^\/einladung\//, 'Einladungslink'],
	[/^\/einrichtung\//, 'Einrichtungslink'],
	[/^\/abmelden$/, 'Abmelden'],
	[/^\/health$/, 'Gesundheitsprüfung'],
	[/^\/marke\//, 'Logos und Symbole für Anmeldeseite und Teams'],
	[/^\/ical\//, 'Kalender-Abo mit geheimem Token'],
	[/^\/teams\//, 'Teams-Einstieg (prüft selbst)'],
	[/^\/terminal\/koppeln$/, 'Infoterminal mit Code koppeln'],
	[/^\/offline$/, 'Offline-Seite der PWA']
];

function routen(dir: string): string[] {
	const out: string[] = [];
	for (const name of readdirSync(dir)) {
		const voll = join(dir, name);
		if (statSync(voll).isDirectory()) out.push(...routen(voll));
		else if (name === '+page.svelte' || name === '+server.ts') {
			const pfad =
				'/' +
				relative(ROUTES, dir)
					.split('/')
					.filter((t) => t && !/^\(.+\)$/.test(t))
					.join('/');
			out.push(pfad === '/' ? '/' : pfad.replace(/\/$/, ''));
		}
	}
	return [...new Set(out)].sort();
}

/** Platzhalter einsetzen, die es nicht gibt */
function adresse(route: string): string {
	return route
		.replace(/\[\.\.\.[^\]]+\]/g, 'gibt/es/nicht')
		.replace(/\[id\]/g, '00000000-0000-4000-8000-00000000ffff')
		.replace(/\[[^\]]+\]/g, 'gibt-es-nicht');
}

test('jede Route als Fremder: keine Inhalte, keine Serverfehler', async ({ baseURL }, info) => {
	test.skip(info.project.name !== 'pc', 'einmal genügt');
	const liste = routen(ROUTES);
	expect(liste.length).toBeGreaterThan(50);
	const fremd = await request.newContext({ baseURL, maxRedirects: 0 });
	const fehler: string[] = [];
	for (const route of liste) {
		const url = adresse(route);
		const antwort = await fremd.get(url, { maxRedirects: 0 });
		const status = antwort.status();
		const ort = antwort.headers()['location'] ?? '';
		if (status >= 500) {
			fehler.push(`${route} → ${status}`);
			continue;
		}
		if (OEFFENTLICH.some(([m]) => m.test(route))) continue;
		const zurAnmeldung = (status === 302 || status === 303) && /\/anmelden/.test(ort);
		// Infoterminal ohne gekoppeltes Gerät: nur die Seite zum Koppeln, kein Inhalt
		const zurKopplung =
			status === 303 && /^\/terminal(\/|$)/.test(route) && ort === '/terminal/koppeln';
		if (!zurAnmeldung && !zurKopplung && ![401, 403, 404].includes(status))
			fehler.push(`${route} → ${status}${ort ? ` (${ort})` : ''}`);
	}
	await fremd.dispose();
	expect(fehler, 'Routen, die Fremden antworten').toEqual([]);
});
