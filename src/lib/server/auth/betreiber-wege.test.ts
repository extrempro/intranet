import { describe, expect, it } from 'vitest';
import { betreiberBestaetigt } from './betreiber-wege.ts';

function erlaubt(method: string, pfad: string, accept = 'application/json', isDataRequest = false) {
	const url = new URL(pfad, 'http://localhost');
	const request = new Request(url, {
		method,
		headers: { accept, 'x-sveltekit-action': 'true' }
	});
	return betreiberBestaetigt({ request, url, isDataRequest });
}

describe('Wege der Betreiber-Konten zum Bestätigen', () => {
	it('erlaubt genau die Anfragen des Dialogs', () => {
		expect(erlaubt('GET', '/bestaetigen/status', '*/*')).toBe(true);
		expect(erlaubt('POST', '/bestaetigen/passkey', '*/*')).toBe(true);
		expect(erlaubt('POST', '/bestaetigen?/code')).toBe(true);
	});

	it('liefert nie eine Seite oder Daten des Intranets', () => {
		expect(erlaubt('GET', '/bestaetigen', 'text/html')).toBe(false);
		for (const accept of ['text/html', '*/*', 'text/html, application/json;q=0.1', ''])
			expect(erlaubt('POST', '/bestaetigen?/code', accept)).toBe(false);
		expect(erlaubt('POST', '/bestaetigen?/code', 'application/json', true)).toBe(false);
		expect(erlaubt('GET', '/bestaetigen/status', '*/*', true)).toBe(false);
		expect(erlaubt('POST', '/bestaetigen?/anders')).toBe(false);
		expect(erlaubt('POST', '/bestaetigen?/code&x=1')).toBe(false);
		expect(erlaubt('GET', '/bestaetigen/fertig')).toBe(false);
		expect(erlaubt('POST', '/konto/sicherheit?/neueCodes')).toBe(false);
	});
});
