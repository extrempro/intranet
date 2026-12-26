import { brandingFor, headLinks, mainBranding } from '#lib/server/tenant-branding.ts';
import { json, redirect, type RequestEvent } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { betreiberBestaetigt } from '#lib/server/auth/betreiber-wege.ts';
import { isSystemAdmin, loadPrincipal } from '#lib/server/auth/access.ts';
import {
	AnsichtFehler,
	ansichtBeenden,
	ansichtZiel,
	erlaubteAktion,
	gesperrtInAnsicht,
	routenPfad
} from '#lib/server/auth/ansicht.ts';
import { getPreferences } from '#lib/server/preferences.ts';
import {
	deleteSessionCookie,
	deleteTeamsSessionCookie,
	SESSION_COOKIE,
	TEAMS_SESSION_COOKIE,
	validateSession
} from '#lib/server/auth/session.ts';
import {
	deleteTerminalCookie,
	TERMINAL_COOKIE,
	terminalPruefen
} from '#lib/server/auth/terminal.ts';

/** Beim Start ausstehende Migrationen einspielen (abschaltbar mit MIGRATE_ON_START=false). */
export const init: ServerInit = async () => {
	if (!process.env.ENCRYPTION_KEY) {
		console.warn('ENCRYPTION_KEY fehlt: Lokale Konten können keinen zweiten Faktor einrichten.');
	}
	if (process.env.MIGRATE_ON_START === 'false') return;
	const { runMigrations } = await import('#lib/server/db/migrate.ts');
	await runMigrations();
	// Ohne System-Admin: Einrichtungslink ins Log (Hauptmandant, erster Admin)
	const { einrichtungslinkBeimStart } = await import('#lib/server/einrichtung.ts');
	await einrichtungslinkBeimStart(process.env.ORIGIN);
	const { startCleanup } = await import('#lib/server/cleanup.ts');
	startCleanup();
	const { startNotifier } = await import('#lib/server/notify.ts');
	startNotifier();
	const { startEntraSync } = await import('#lib/server/auth/entra-sync.ts');
	startEntraSync();
	const { startUmzuege } = await import('#lib/server/files/umzug.ts');
	startUmzuege();
	const { startMediathek } = await import('#lib/server/mediathek.ts');
	startMediathek();
	const { startAlarm } = await import('#lib/server/alarm.ts');
	startAlarm();
};

/**
 * Sicherheits-Header für jede Antwort.
 * Die Content Security Policy setzt SvelteKit selbst (vite.config.ts).
 */
const securityHeaders: Record<string, string> = {
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Cross-Origin-Resource-Policy': 'same-origin',
	'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
};

/** Ohne Anmeldung erreichbar. Alles andere nur mit gültiger Sitzung. */
/** /einrichtung: Ersteinrichtung und Notfallzugang über einen Link aus dem Log. */
/** /ical: persönliches Kalender-Abo, geschützt durch den geheimen Link (Kap. 8.8). */
/** /teams/app: Einstieg der Teams-App (Anmeldung per SSO), /teams/anmelden: Token-Tausch. */
/** /status: Zustand für einen Monitor, geschützt durch STATUS_TOKEN (Kap. 14.2). */
/** /terminal: Infoterminals, jede Seite prüft das gekoppelte Gerät selbst (Kap. 8.18). */
const PUBLIC_PATHS = [
	'/anmelden',
	'/einladung',
	'/einrichtung',
	'/health',
	'/ical',
	'/status',
	'/teams/app',
	'/teams/anmelden',
	'/teams/teams.js',
	'/marke',
	'/terminal'
];

/** Was ein gekoppeltes Infoterminal abrufen darf; Anmelden geht dort nicht (Kap. 8.18). */
const TERMINAL_PATHS = ['/terminal', '/marke', '/health'];
const amTerminalErlaubt = (pathname: string) =>
	TERMINAL_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

function isPublic(pathname: string): boolean {
	return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Betreiber-Konten sehen nur ihre eigene Oberfläche (Kap. 4.3). */
const OPERATOR_PATHS = ['/betreiber', '/abmelden'];

function operatorMay(pathname: string, method: string): boolean {
	if (OPERATOR_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return true;
	// Speisepläne des eigenen Standorts (Prüfung in /dateien/[id])
	return method === 'GET' && /^\/dateien\/[0-9a-f-]{36}$/i.test(pathname);
}

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.person = null;
	event.locals.session = null;
	event.locals.principal = null;
	event.locals.theme = 'auto';
	event.locals.teams = false;
	event.locals.terminal = null;

	// Im Browser das normale Cookie, in der Teams-App das partitionierte Teams-Cookie
	const browserToken = event.cookies.get(SESSION_COOKIE);
	const teamsToken = browserToken ? undefined : event.cookies.get(TEAMS_SESSION_COOKIE);
	const token = browserToken ?? teamsToken;
	if (token) {
		const session = await validateSession(token);
		if (session) {
			event.locals.person = session.person;
			event.locals.session = {
				id: session.id,
				authMethod: session.authMethod,
				confirmedAt: session.confirmedAt
			};
			// Rollen und Mitgliedschaften je Anfrage frisch, damit Entzug sofort wirkt
			const [principal, prefs] = await Promise.all([
				loadPrincipal(session.person),
				getPreferences(session.person.id)
			]);
			event.locals.principal = principal;
			if (session.ansicht) await ansichtAnwenden(event, session.id, principal, session.ansicht);
			event.locals.theme = prefs.theme;
			event.locals.teams = Boolean(teamsToken);
		} else if (teamsToken) {
			deleteTeamsSessionCookie(event.cookies);
		} else {
			deleteSessionCookie(event.cookies);
		}
	}

	// Infoterminal: eigenes Gerätetoken statt Sitzung. Das Gerät sieht nur /terminal,
	// damit an einem gemeinsam genutzten Gerät keine persönliche Sitzung entsteht.
	const geraeteToken = event.cookies.get(TERMINAL_COOKIE);
	if (geraeteToken && !event.locals.person) {
		event.locals.terminal = await terminalPruefen(geraeteToken, event.cookies);
		if (!event.locals.terminal) deleteTerminalCookie(event.cookies);
		else if (!amTerminalErlaubt(event.url.pathname)) {
			if (event.request.method !== 'GET' && event.request.method !== 'HEAD')
				return mitKoepfen(new Response('Am Infoterminal nicht möglich.', { status: 403 }));
			return mitKoepfen(
				new Response(null, {
					status: 303,
					headers: { Location: '/terminal', 'Cache-Control': 'private, no-store' }
				})
			);
		}
	}

	if (!event.locals.person && !isPublic(event.url.pathname)) {
		const ziel = event.url.pathname + event.url.search;
		// Eingebettet (Teams-App): neu per SSO anmelden statt Anmeldeseite im Rahmen
		if (event.request.headers.get('sec-fetch-dest') === 'iframe')
			redirect(303, `/teams/app?ziel=${encodeURIComponent(ziel)}`);
		redirect(303, ziel === '/' ? '/anmelden' : `/anmelden?ziel=${encodeURIComponent(ziel)}`);
	}

	// Ansicht als … (Kap. 14): nur lesen, persönliche Bereiche gesperrt
	if (event.locals.ansicht) {
		const { pathname, search } = event.url;
		const method = event.request.method;
		if (method !== 'GET' && method !== 'HEAD' && !erlaubteAktion(pathname, search))
			return mitKoepfen(ansichtSperre(event));
		if (gesperrtInAnsicht(event.route.id, pathname))
			redirect(303, `/ansicht?gesperrt=${encodeURIComponent(routenPfad(event.route.id))}`);
	}

	if (
		event.locals.principal?.operatorLocationId &&
		!isPublic(event.url.pathname) &&
		!operatorMay(event.url.pathname, event.request.method) &&
		!betreiberBestaetigt(event)
	) {
		redirect(303, '/betreiber');
	}

	const theme = event.locals.theme;
	// Favicon und App-Symbol des Mandanten (vor der Anmeldung: Hauptmandant)
	let symbole: string | null = null;
	const response = await resolve(event, {
		// Darstellung schon im HTML setzen, damit nichts flackert
		transformPageChunk: async ({ html }) => {
			if (!html.includes('%intranet.')) return html;
			symbole ??= headLinks(
				event.locals.person || event.locals.terminal
					? await brandingFor((event.locals.person ?? event.locals.terminal)!.tenantId)
					: await mainBranding()
			);
			return html.replace('%intranet.theme%', theme).replace('%intranet.symbole%', symbole);
		}
	});
	for (const [name, value] of Object.entries(securityHeaders)) {
		response.headers.set(name, value);
	}
	// Verweigerte Zugriffe angemeldeter Personen protokollieren (ASVS 5.0 V16.3.2)
	if (
		response.status === 403 &&
		event.locals.person &&
		!event.locals.bestaetigungVerlangt &&
		!event.locals.ansicht
	) {
		const { zugriffVerweigert } = await import('#lib/server/audit-zugriff.ts');
		await zugriffVerweigert(event);
	}
	// Angemeldete Inhalte nicht in gemeinsamen Caches ablegen
	// (Mandantenbilder unter /marke sind öffentlich und dürfen zwischengespeichert werden)
	if ((event.locals.person || event.locals.terminal) && !event.url.pathname.startsWith('/marke/'))
		response.headers.set('Cache-Control', 'private, no-store');
	return response;
};

/**
 * Ansicht als … (Kap. 14): Für die Dauer gelten Person und Rechte der
 * angesehenen Person. Abgelaufen, Admin-Recht entzogen oder Person nicht mehr
 * geeignet: Die Ansicht endet sofort und der Admin sieht wieder sich selbst.
 */
async function ansichtAnwenden(
	event: RequestEvent,
	sessionId: string,
	admin: App.Locals['principal'] & object,
	ansicht: { personId: string; bis: Date }
) {
	const abgelaufen = ansicht.bis.getTime() <= Date.now();
	let ziel: Awaited<ReturnType<typeof ansichtZiel>> | null = null;
	if (!abgelaufen && isSystemAdmin(admin)) {
		try {
			ziel = await ansichtZiel(admin, ansicht.personId);
		} catch (err) {
			if (!(err instanceof AnsichtFehler)) throw err;
		}
	}
	if (!ziel) {
		await ansichtBeenden(
			sessionId,
			admin.personId,
			{ id: ansicht.personId, tenantId: null },
			abgelaufen ? 'abgelaufen' : 'ungueltig',
			event.getClientAddress()
		);
		return;
	}
	const adminPerson = event.locals.person!;
	event.locals.person = {
		id: ziel.id,
		tenantId: ziel.tenantId,
		email: ziel.email,
		displayName: ziel.displayName
	};
	event.locals.principal = { ...ziel.principal, ansicht: true };
	event.locals.ansicht = {
		adminId: adminPerson.id,
		adminName: adminPerson.displayName,
		name: ziel.displayName,
		bis: ansicht.bis
	};
}

/** Änderungen in der Ansicht ablehnen, passend zur Art der Anfrage. */
function ansichtSperre(event: RequestEvent): Response {
	const fehler = `In der Ansicht als ${event.locals.ansicht!.name} kannst du nichts ändern.`;
	// Formular-Aktion mit JavaScript: als Fehler des Formulars (devalue-Format)
	if (event.request.headers.get('x-sveltekit-action') === 'true')
		return json({
			type: 'failure',
			status: 403,
			data: JSON.stringify([{ fehler: 1, ansicht: 2 }, fehler, true])
		});
	// Formular ohne JavaScript: zur Seite der Ansicht mit Hinweis
	if (
		event.url.search.startsWith('?/') ||
		event.request.headers.get('sec-fetch-mode') === 'navigate'
	)
		return new Response(null, { status: 303, headers: { location: '/ansicht?gesperrt=aktion' } });
	return json({ fehler }, { status: 403 });
}

function mitKoepfen(res: Response): Response {
	for (const [name, value] of Object.entries(securityHeaders)) res.headers.set(name, value);
	res.headers.set('Cache-Control', 'private, no-store');
	return res;
}
