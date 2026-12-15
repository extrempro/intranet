/**
 * „Ansicht als …“ (Kap. 14): Ein System-Admin sieht das Intranet mit den Rechten
 * einer anderen Person, um zu prüfen, wie Rechte greifen.
 *
 * - Echte Rechte: Für die Dauer der Ansicht gilt der Principal der Person, auch
 *   für die Row-Level Security (app_person_id).
 * - Nur lesen: Jede Änderung wird im Hook abgelehnt (außer „Beenden“ und Abmelden).
 * - Persönliche Bereiche (Nachrichten, Benachrichtigungen, Konto, Entwürfe, Push)
 *   sind gesperrt; Inhalte „Nur für unser Team“ zeigen nur Titel (Kap. 8.17).
 * - Höchstens 30 Minuten, nach erneuter Anmeldung; Start und Ende im
 *   Sicherheitsprotokoll; die Person bekommt eine Benachrichtigung.
 */
import { and, eq, sql } from 'drizzle-orm';
import { audit } from '../audit.ts';
import { db } from '../db/index.ts';
import { locationOperators, persons, sessions } from '../db/schema.ts';
import { notify } from '../notify.ts';
import { isSystemAdmin, loadPrincipal, type Principal } from './access.ts';

export const ANSICHT_MS = 30 * 60_000;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Bereiche mit persönlichen Daten der Person: in der Ansicht gesperrt. */
export const PERSOENLICH = [
	'/nachrichten',
	'/benachrichtigungen',
	'/konto',
	'/entwuerfe',
	'/push',
	'/rueckmeldung'
];

export function persoenlicherBereich(pfad: string): boolean {
	return PERSOENLICH.some((p) => pfad === p || pfad.startsWith(`${p}/`));
}

/**
 * Pfad der getroffenen Route ohne Gruppen: „/(app)/konto/daten“ → „/konto/daten“.
 * Die Sperre prüft die Route, nicht die Adresse der Anfrage: Die Adresse kann
 * dieselbe Route auch kodiert treffen („/%6bonto“), ein Vergleich von
 * Zeichenketten am Roh-Pfad lässt sich so umgehen.
 */
export function routenPfad(routeId: string | null): string {
	return (routeId ?? '').replace(/\/\([^/)]+\)/g, '') || '/';
}

/** Ist die Anfrage in der Ansicht gesperrt? Route und (dekodierte) Adresse zählen beide. */
export function gesperrtInAnsicht(routeId: string | null, pathname: string): boolean {
	let dekodiert = pathname;
	try {
		dekodiert = decodeURIComponent(pathname);
	} catch {
		// ungültige Kodierung: die Route entscheidet
	}
	return (
		persoenlicherBereich(routenPfad(routeId)) ||
		persoenlicherBereich(pathname) ||
		persoenlicherBereich(dekodiert.toLowerCase())
	);
}

/** Anfragen, die in der Ansicht erlaubt sind, obwohl sie keine GET-Anfragen sind. */
export function erlaubteAktion(pfad: string, search: string): boolean {
	return (pfad === '/ansicht' && search.startsWith('?/beenden')) || pfad === '/abmelden';
}

export class AnsichtFehler extends Error {}

/** Darf der Admin die Ansicht als diese Person starten? Liefert Name und Mandant. */
export async function ansichtZiel(admin: Principal, zielId: string) {
	if (!isSystemAdmin(admin)) throw new AnsichtFehler('Nur System-Admins können das.');
	if (!GUID.test(zielId)) throw new AnsichtFehler('Person nicht gefunden.');
	if (zielId === admin.personId) throw new AnsichtFehler('Das bist du selbst.');
	const [ziel] = await db
		.select({
			id: persons.id,
			tenantId: persons.tenantId,
			email: persons.email,
			displayName: persons.displayName,
			status: persons.status,
			betreiber: sql<boolean>`exists (select 1 from ${locationOperators} lo where lo.person_id = ${persons.id})`
		})
		.from(persons)
		.where(eq(persons.id, zielId));
	if (!ziel) throw new AnsichtFehler('Person nicht gefunden.');
	if (ziel.status !== 'active')
		throw new AnsichtFehler('Für gesperrte Konten gibt es keine Ansicht.');
	if (ziel.betreiber)
		throw new AnsichtFehler(
			'Betreiber-Konten haben eine eigene Oberfläche, dafür gibt es keine Ansicht.'
		);
	const p = await loadPrincipal(ziel);
	if (isSystemAdmin(p)) throw new AnsichtFehler('Für andere System-Admins gibt es keine Ansicht.');
	return { ...ziel, principal: p };
}

/** Grund, warum die Ansicht für diese Person nicht geht (für den Knopf), sonst null. */
export async function ansichtGrund(admin: Principal, zielId: string): Promise<string | null> {
	try {
		await ansichtZiel(admin, zielId);
		return null;
	} catch (err) {
		if (err instanceof AnsichtFehler) return err.message;
		throw err;
	}
}

function zeitpunkt(d: Date): string {
	return d.toLocaleString('de-DE', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Europe/Berlin'
	});
}

export async function ansichtStarten(
	admin: Principal & { name: string },
	sessionId: string,
	zielId: string,
	ip?: string,
	jetzt = new Date()
) {
	const ziel = await ansichtZiel(admin, zielId);
	const bis = new Date(jetzt.getTime() + ANSICHT_MS);
	await db
		.update(sessions)
		.set({ ansichtPersonId: ziel.id, ansichtBis: bis })
		.where(and(eq(sessions.id, sessionId), eq(sessions.personId, admin.personId)));
	await audit({
		category: 'security',
		action: 'ansicht.start',
		actorId: admin.personId,
		tenantId: ziel.tenantId,
		entityType: 'person',
		entityId: ziel.id,
		details: { bis: bis.toISOString() },
		ip
	});
	await notify('ansicht', [ziel.id], {
		title: 'Ein System-Admin hat das Intranet mit deinen Rechten angesehen',
		detail: `${admin.name} am ${zeitpunkt(jetzt)} Uhr, um Rechte zu prüfen. Nur lesen, ohne Nachrichten, Benachrichtigungen und Konto.`,
		link: '/konto'
	});
	return { name: ziel.displayName, bis };
}

export async function ansichtBeenden(
	sessionId: string,
	adminId: string,
	ziel: { id: string; tenantId: string | null } | null,
	grund: 'beendet' | 'abgelaufen' | 'ungueltig',
	ip?: string
) {
	await db
		.update(sessions)
		.set({ ansichtPersonId: null, ansichtBis: null })
		.where(eq(sessions.id, sessionId));
	await audit({
		category: 'security',
		action: 'ansicht.ende',
		actorId: adminId,
		tenantId: ziel?.tenantId ?? null,
		entityType: 'person',
		entityId: ziel?.id ?? '',
		details: { grund },
		ip
	});
}
