import { audit } from '#lib/server/audit.ts';
import { limiter } from '#lib/server/rate-limit.ts';
import { statusToken, tokenPasst } from '#lib/server/status-token.ts';
import { zustand } from '#lib/server/zustand.ts';
import type { RequestHandler } from './$types';

/** Ein Monitor fragt etwa jede Minute ab; mehr ist kein normaler Betrieb. */
const abfragen = limiter(30, 60_000);
/** Falsche Tokens je Adresse, danach gesperrt bis das Fenster abläuft */
const fehlversuche = limiter(10, 10 * 60_000);

const KOPF = {
	'Cache-Control': 'no-store',
	'X-Robots-Tag': 'noindex',
	'Referrer-Policy': 'no-referrer'
};

const leer = (status: number, extra: Record<string, string> = {}) =>
	new Response(null, { status, headers: { ...KOPF, ...extra } });

/**
 * Zustand für einen Monitor (Kap. 14.2, docs/inbetriebnahme.md): JSON mit den
 * Prüfungen, HTTP 503 bei einem Fehler. Nur mit STATUS_TOKEN im Header
 * „Authorization: Bearer …“; ohne eingerichteten Token gibt es den Pfad nicht.
 * Enthält keine Personendaten.
 */
export const GET: RequestHandler = async ({ request, getClientAddress }) => {
	const soll = statusToken();
	if (!soll) return leer(404);
	const ip = getClientAddress();
	const warten = fehlversuche.retryAfter(ip);
	if (warten > 0) return leer(429, { 'Retry-After': String(warten) });
	if (!abfragen.hit(ip)) return leer(429, { 'Retry-After': String(abfragen.retryAfter(ip)) });
	if (!tokenPasst(request.headers.get('authorization'), soll)) {
		fehlversuche.hit(ip);
		await audit({ category: 'security', action: 'status.denied', ip });
		return leer(401, { 'WWW-Authenticate': 'Bearer' });
	}
	const z = await zustand();
	return new Response(JSON.stringify(z), {
		status: z.gesamt === 'fehler' ? 503 : 200,
		headers: { ...KOPF, 'Content-Type': 'application/json; charset=utf-8' }
	});
};
