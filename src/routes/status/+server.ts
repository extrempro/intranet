import { audit } from '#lib/server/audit.ts';
import { limiter } from '#lib/server/rate-limit.ts';
import { statusToken, tokenPasst } from '#lib/server/status-token.ts';
import { zustand } from '#lib/server/zustand.ts';
import type { RequestHandler } from './$types';

/** Ein Monitor fragt etwa jede Minute ab; mehr ist kein normaler Betrieb. */
const abfragen = limiter(30, 60_000);
/** Falsche Tokens je Adresse: danach nur noch 429, ohne Protokolleintrag */
const fehlversuche = limiter(10, 10 * 60_000);
/** Protokolleinträge für falsche Tokens insgesamt (z. B. viele IPv6-Adressen) */
const protokoll = limiter(100, 10 * 60_000);

const KOPF = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };

const leer = (status: number, extra: Record<string, string> = {}) =>
	new Response(null, { status, headers: { ...KOPF, ...extra } });

/**
 * Adresse der Verbindung selbst. Der Monitor fragt direkt ab (ohne Proxy);
 * ADDRESS_HEADER gilt hier nicht, sonst fehlt der Header (Fehler 500) oder
 * ließe sich frei setzen.
 */
function verbindung(platform: App.Platform | undefined): string {
	const req = (platform as { req?: { socket?: { remoteAddress?: string } } } | undefined)?.req;
	return req?.socket?.remoteAddress ?? 'unbekannt';
}

/**
 * Zustand für einen Monitor (Kap. 14.2, docs/inbetriebnahme.md): JSON mit den
 * Prüfungen, HTTP 503 bei einem Fehler. Nur mit STATUS_TOKEN im Header
 * „Authorization: Bearer …“; ohne eingerichteten Token gibt es den Pfad nicht.
 * Ein richtiger Token wird nie wegen fremder Fehlversuche gesperrt.
 * Enthält keine Personendaten.
 */
export const GET: RequestHandler = async ({ request, platform }) => {
	const soll = statusToken();
	if (!soll) return leer(404);
	const ip = verbindung(platform);
	if (!tokenPasst(request.headers.get('authorization'), soll)) {
		if (!fehlversuche.hit(ip))
			return leer(429, { 'Retry-After': String(fehlversuche.retryAfter(ip)) });
		if (protokoll.hit('alle')) await audit({ category: 'security', action: 'status.denied', ip });
		return leer(401, { 'WWW-Authenticate': 'Bearer' });
	}
	if (!abfragen.hit(ip)) return leer(429, { 'Retry-After': String(abfragen.retryAfter(ip)) });
	const z = await zustand();
	return new Response(JSON.stringify(z), {
		status: z.gesamt === 'fehler' ? 503 : 200,
		headers: { ...KOPF, 'Content-Type': 'application/json; charset=utf-8' }
	});
};
