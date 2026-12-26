/**
 * Betreiber-Konten sehen nur ihre eigene Oberfläche (Kap. 4.3). Ausnahme: der Dialog
 * „Anmeldung bestätigen“ auf ihrer Sicherheitsseite. Erlaubt sind nur seine Anfragen mit
 * JSON-Antwort, nie die Seite /bestaetigen selbst, denn sie gehört zum Intranet.
 */
export function betreiberBestaetigt(event: {
	request: Request;
	url: URL;
	isDataRequest: boolean;
}): boolean {
	const { request, url, isDataRequest } = event;
	if (isDataRequest) return false;
	if (url.pathname === '/bestaetigen/status') return request.method === 'GET';
	if (request.method !== 'POST') return false;
	if (url.pathname === '/bestaetigen/passkey') return true;
	return (
		url.pathname === '/bestaetigen' &&
		url.search === '?/code' &&
		// SvelteKit entscheidet anhand von Accept, ob JSON oder eine ganze Seite kommt
		request.headers.get('accept') === 'application/json'
	);
}
