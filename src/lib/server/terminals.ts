/**
 * Infoterminals (Kap. 8.18): Inhalte für das Gerät und Verwaltung der Geräte.
 * Inhalte kommen mit der App-Rolle nur aus den Sichten terminal_*, die alle
 * Bedingungen selbst prüfen. Speiseplan und Öffnungszeiten gelten je Standort.
 */
import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import { renderSVG } from 'uqr';
import { addDays, berlinNow } from '../canteen.ts';
import { audit } from './audit.ts';
import { canAdministerTenant, type Principal } from './auth/access.ts';
import { CODE_MINUTEN, codeAnzeige, neuerCode, type TerminalGeraet } from './auth/terminal.ts';
import { canteenView } from './canteen.ts';
import { sha256Hex } from './crypto.ts';
import { db, scoped, type ScopedTx } from './db/index.ts';
import {
	locations,
	tenants,
	terminalBeitraege,
	terminalDateien,
	terminalPlaene,
	terminals,
	terminalTermine
} from './db/schema.ts';
import { excerpt, terminalHtml } from './html.ts';
import { administrableTenants } from './units.ts';

export class TerminalFehler extends Error {}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BEITRAEGE = 12;
const TERMIN_TAGE = 60;
const MAX_TERMINE = 12;

// ---------------------------------------------------------------------------
// Lesen am Terminal
// ---------------------------------------------------------------------------

/** App-Rolle mit dem Mandanten des Geräts, ohne Person */
const lesen = <T>(t: TerminalGeraet, fn: (tx: ScopedTx) => Promise<T>) =>
	scoped({ tenantId: t.tenantId, personId: '' }, fn);

/** QR-Code als SVG; die Adresse baut der Server aus ORIGIN und einer geprüften ID. */
export const qrCode = (adresse: string) => renderSVG(adresse, { border: 2 });

/**
 * Kantine ohne Freitexte („Kontakt“, Hinweis, Grund einer Schließzeit): Dort können
 * Namen stehen, und für sie gibt es keinen Haken „Am Infoterminal zeigen“.
 */
async function kantineAm(t: TerminalGeraet) {
	const k = t.locationId ? await canteenView(t.locationId) : null;
	if (!k) return null;
	return {
		name: k.name,
		place: k.place,
		hours: k.hours,
		today: k.today,
		status: k.status,
		closedToday: k.closedToday,
		activeClosure: k.activeClosure && { ...k.activeClosure, reason: null },
		announced: k.announced.map((c) => ({ ...c, reason: null })),
		speiseplaene: [...(k.current ? [k.current] : []), ...k.upcoming].map((m) => ({
			id: m.id,
			title: m.title,
			validFrom: m.validFrom,
			validUntil: m.validUntil,
			fileId: m.fileId
		}))
	};
}

export async function terminalStart(t: TerminalGeraet) {
	const bis = addDays(berlinNow().date, TERMIN_TAGE);
	const [inhalte, kantine] = await Promise.all([
		lesen(t, async (tx) => ({
			beitraege: await tx
				.select({
					id: terminalBeitraege.id,
					title: terminalBeitraege.title,
					bodyText: terminalBeitraege.bodyText,
					publishAt: terminalBeitraege.publishAt,
					unitName: terminalBeitraege.unitName,
					dringend: sql<boolean>`coalesce(${terminalBeitraege.urgentUntil} > now(), false)`
				})
				.from(terminalBeitraege)
				.orderBy(
					desc(sql`coalesce(${terminalBeitraege.urgentUntil} > now(), false)`),
					desc(sql`coalesce(${terminalBeitraege.pinnedUntil} > now(), false)`),
					desc(terminalBeitraege.publishAt)
				)
				.limit(MAX_BEITRAEGE),
			termine: await tx
				.select()
				.from(terminalTermine)
				.where(lte(terminalTermine.date, bis))
				.orderBy(
					asc(terminalTermine.date),
					desc(terminalTermine.allDay),
					asc(terminalTermine.startTime)
				)
				.limit(MAX_TERMINE),
			plaene: await tx
				.select()
				.from(terminalPlaene)
				.orderBy(asc(terminalPlaene.validFrom), asc(terminalPlaene.title))
		})),
		kantineAm(t)
	]);
	return {
		beitraege: inhalte.beitraege.map(({ bodyText, ...b }) => ({
			...b,
			auszug: excerpt(bodyText, 160)
		})),
		termine: inhalte.termine,
		plaene: inhalte.plaene,
		kantine
	};
}

export async function terminalBeitrag(t: TerminalGeraet, id: string) {
	if (!GUID.test(id)) return null;
	return lesen(t, async (tx) => {
		const [b] = await tx.select().from(terminalBeitraege).where(eq(terminalBeitraege.id, id));
		if (!b) return null;
		const dateien = await tx
			.select()
			.from(terminalDateien)
			.where(eq(terminalDateien.newsId, id))
			.orderBy(asc(terminalDateien.position));
		return {
			id: b.id,
			title: b.title,
			publishAt: b.publishAt,
			unitName: b.unitName,
			html: terminalHtml(b.bodyHtml, new Set(dateien.map((d) => d.fileId))),
			/** Angehängte Bilder; andere Anhänge gibt es nur nach Anmeldung am Handy */
			bilder: dateien
				.filter((d) => d.position !== null)
				.map((d) => ({ id: d.fileId, text: d.description }))
		};
	});
}

export async function terminalTermin(t: TerminalGeraet, id: string) {
	if (!GUID.test(id)) return null;
	const [e] = await lesen(t, (tx) =>
		tx.select().from(terminalTermine).where(eq(terminalTermine.id, id))
	);
	return e ?? null;
}

export async function terminalPlan(t: TerminalGeraet, id: string) {
	if (!GUID.test(id)) return null;
	const [p] = await lesen(t, (tx) =>
		tx.select().from(terminalPlaene).where(eq(terminalPlaene.id, id))
	);
	return p ?? null;
}

/** Öffnungszeiten und Speiseplan (gewählter, sonst der aktuelle oder nächste) */
export async function terminalSpeiseplan(t: TerminalGeraet, id: string | null) {
	const kantine = await kantineAm(t);
	if (!kantine) return null;
	const alle = kantine.speiseplaene;
	return { kantine, plan: alle.find((m) => m.id === id) ?? alle[0] ?? null };
}

export async function terminalDateiErlaubt(t: TerminalGeraet, fileId: string): Promise<boolean> {
	if (!GUID.test(fileId)) return false;
	const [d] = await lesen(t, (tx) =>
		tx
			.select({ id: terminalDateien.fileId })
			.from(terminalDateien)
			.where(eq(terminalDateien.fileId, fileId))
			.limit(1)
	);
	if (d) return true;
	const kantine = await kantineAm(t);
	return Boolean(kantine?.speiseplaene.some((m) => m.fileId === fileId));
}

// ---------------------------------------------------------------------------
// Haken „Am Infoterminal zeigen“
// ---------------------------------------------------------------------------

/** Den Haken bieten die Formulare nur an, wenn es Terminals gibt. */
export async function terminalsVorhanden(): Promise<boolean> {
	const [t] = await db.select({ id: terminals.id }).from(terminals).limit(1);
	return Boolean(t);
}

// ---------------------------------------------------------------------------
// Verwaltung → Infoterminals
// ---------------------------------------------------------------------------

export async function terminalVerwaltung(p: Principal) {
	const mandanten = await administrableTenants(p);
	const ids = mandanten.map((m) => m.id);
	if (!ids.length) return { mandanten: [], standorte: [], geraete: [] };
	const [standorte, geraete] = await Promise.all([
		db
			.select({ id: locations.id, name: locations.name, tenantId: locations.tenantId })
			.from(locations)
			.where(and(inArray(locations.tenantId, ids), eq(locations.active, true)))
			.orderBy(asc(locations.name)),
		db
			.select({
				id: terminals.id,
				name: terminals.name,
				tenantName: tenants.name,
				locationName: locations.name,
				pairedAt: terminals.pairedAt,
				lastSeenAt: terminals.lastSeenAt,
				codeOffen: sql<boolean>`coalesce(${terminals.codeExpiresAt} > now(), false)`
			})
			.from(terminals)
			.innerJoin(tenants, eq(tenants.id, terminals.tenantId))
			.leftJoin(locations, eq(locations.id, terminals.locationId))
			.where(inArray(terminals.tenantId, ids))
			.orderBy(asc(tenants.name), asc(terminals.name))
	]);
	return {
		mandanten: mandanten.map((m) => ({ id: m.id, name: m.name })),
		standorte,
		geraete
	};
}

function codeWerte() {
	const code = neuerCode();
	return {
		code,
		werte: {
			codeHash: sha256Hex(code),
			codeExpiresAt: new Date(Date.now() + CODE_MINUTEN * 60_000)
		}
	};
}

export async function terminalAnlegen(
	p: Principal,
	input: { tenantId: string; locationId: string; name: string },
	ip: string
) {
	if (!GUID.test(input.tenantId) || !canAdministerTenant(p, input.tenantId))
		throw new TerminalFehler('Für diesen Mandanten darfst du keine Infoterminals anlegen.');
	const name = input.name.trim().slice(0, 80);
	if (name.length < 2) throw new TerminalFehler('Gib bitte einen Namen an.');
	const locationId = input.locationId || null;
	if (locationId) {
		const [l] = GUID.test(locationId)
			? await db
					.select({ id: locations.id })
					.from(locations)
					.where(and(eq(locations.id, locationId), eq(locations.tenantId, input.tenantId)))
			: [];
		if (!l) throw new TerminalFehler('Der Standort gehört nicht zu diesem Mandanten.');
	}
	const { code, werte } = codeWerte();
	const [row] = await db
		.insert(terminals)
		.values({ tenantId: input.tenantId, locationId, name, ...werte })
		.returning({ id: terminals.id });
	await audit({
		category: 'admin',
		action: 'terminal.create',
		actorId: p.personId,
		tenantId: input.tenantId,
		entityType: 'terminal',
		entityId: row.id,
		details: { name, locationId },
		ip
	});
	return { name, code: codeAnzeige(code) };
}

async function laden(p: Principal, id: string) {
	const [t] = GUID.test(id) ? await db.select().from(terminals).where(eq(terminals.id, id)) : [];
	if (!t || !canAdministerTenant(p, t.tenantId))
		throw new TerminalFehler('Dieses Infoterminal gibt es nicht oder nicht mehr.');
	return t;
}

/** Neuer Code, z. B. nach einem Gerätetausch. Das bisherige Gerät gilt bis zum Einlösen. */
export async function terminalNeuerCode(p: Principal, id: string, ip: string) {
	const t = await laden(p, id);
	const { code, werte } = codeWerte();
	await db.update(terminals).set(werte).where(eq(terminals.id, t.id));
	await audit({
		category: 'admin',
		action: 'terminal.code',
		actorId: p.personId,
		tenantId: t.tenantId,
		entityType: 'terminal',
		entityId: t.id,
		details: { name: t.name },
		ip
	});
	return { name: t.name, code: codeAnzeige(code) };
}

/** Entfernen sperrt das Gerät sofort. */
export async function terminalEntfernen(p: Principal, id: string, ip: string) {
	const t = await laden(p, id);
	await db.delete(terminals).where(eq(terminals.id, t.id));
	await audit({
		category: 'admin',
		action: 'terminal.remove',
		actorId: p.personId,
		tenantId: t.tenantId,
		entityType: 'terminal',
		entityId: t.id,
		details: { name: t.name },
		ip
	});
	return t.name;
}
