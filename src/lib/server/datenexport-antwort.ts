/** Gemeinsame Teile für den Datenexport (Konto und Verwaltung). */

/**
 * Der Export ist ein GET mit Folgen (Protokoll, Hinweis an die Person,
 * Begrenzung). Ein Link oder Formular einer fremden Seite darf ihn nicht
 * auslösen: Browser senden Sec-Fetch-Site; erlaubt sind nur Aufrufe von der
 * eigenen Seite oder direkt (Adresszeile, Lesezeichen).
 */
export function fremdeSeite(request: Request): boolean {
	const site = request.headers.get('sec-fetch-site');
	return site !== null && site !== 'same-origin' && site !== 'none';
}

export function zipAntwort(name: string, data: Uint8Array): Response {
	return new Response(Buffer.from(data), {
		headers: {
			'Content-Type': 'application/zip',
			'Content-Disposition': `attachment; filename="${name}"`,
			'Content-Length': String(data.length),
			'Cache-Control': 'private, no-store',
			'X-Content-Type-Options': 'nosniff'
		}
	});
}
