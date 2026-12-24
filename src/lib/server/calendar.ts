/**
 * Kalender (Kap. 8.8, 15). Ausnahme von der Mandantentrennung (Grundprinzip 3):
 * Über „Aus: …“ lassen sich Termine weiterer Mandanten einblenden, daher
 * dürfen alle Angemeldeten jeden Termin öffnen. Anlegen nur mit dem Recht
 * „Termine“ und wenn die Einheit Termine haben darf (Regel/Ausnahme).
 */
import {
	and,
	asc,
	eq,
	exists,
	gte,
	ilike,
	inArray,
	isNotNull,
	isNull,
	lt,
	lte,
	or,
	sql
} from 'drizzle-orm';
import { addDays, berlinNow } from '../canteen.ts';
import { validateEvent, type EventErrors, type EventInput } from '../calendar.ts';
import { mayCreateEvents, unitTypeLabel } from '../roles.ts';
import {
	canWriteEvents,
	eventUnitIds,
	siehtIntern,
	teamBedingung,
	verdeckt,
	type Principal
} from './auth/access.ts';

/** Ansicht als … (Kap. 14): interne Termine nur mit Titel und Zeit */
function abdecken<T extends { place: string | null; description?: string | null }>(
	p: Principal,
	teamScope: string | null,
	r: T
): T {
	return verdeckt(p, teamScope) ? { ...r, place: null, description: null } : r;
}
import { decryptSecret, encryptSecret, randomToken, sha256Hex } from './crypto.ts';
import { doc, matches } from './fts.ts';
import { getRetention } from './retention.ts';
import { audit } from './audit.ts';
import { db } from './db/index.ts';
import {
	calendarFeeds,
	events,
	eventTenants,
	locationOperators,
	personPreferences,
	persons,
	tenants,
	units,
	type CalendarFeedConfig
} from './db/schema.ts';
import { getContentRules } from './rules.ts';

export class CalendarError extends Error {}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Platzhalter für „keine Auswahl“ in inArray */
const GUID_NONE = '00000000-0000-0000-0000-000000000000';

// ---------------------------------------------------------------------------
// Mandanten und „Aus: …“
// ---------------------------------------------------------------------------

export async function allTenants() {
	return db
		.select({ id: tenants.id, name: tenants.name, short: tenants.shortName })
		.from(tenants)
		.orderBy(asc(tenants.name));
}

/** Weitere Mandanten aus „Aus: …“ (ohne den eigenen). */
export async function getCalendarTenants(p: Principal): Promise<string[]> {
	const [row] = await db
		.select({ t: personPreferences.calendarTenants })
		.from(personPreferences)
		.where(eq(personPreferences.personId, p.personId));
	return (row?.t ?? []).filter((id) => id !== p.tenantId);
}

export async function setCalendarTenants(p: Principal, ids: string[]) {
	const known = new Set((await allTenants()).map((t) => t.id));
	const list = [...new Set(ids)].filter((id) => known.has(id) && id !== p.tenantId);
	await db
		.insert(personPreferences)
		.values({ personId: p.personId, calendarTenants: list })
		.onConflictDoUpdate({ target: personPreferences.personId, set: { calendarTenants: list } });
	return list;
}

/**
 * Interne Termine (Kap. 8.17) für eine Person ohne geladene Rechte (Abo-Link):
 * dieselbe Regel wie teamBedingung bzw. die Datenbank-Funktion app_team_zugang.
 */
function teamFuerPerson(personId: string) {
	return sql`(${events.teamScope} is null
		or ${events.createdBy} = ${personId}
		or exists (select 1 from unit_members m where m.unit_id = ${events.unitId} and m.person_id = ${personId} and (${events.teamScope} = 'mitglieder' or m.is_primary))
		or exists (select 1 from units u where u.id = ${events.unitId} and ${personId}::uuid in (u.lead_person_id, u.second_lead_person_id, u.deputy_person_id))
		or exists (select 1 from role_assignments r where r.person_id = ${personId} and r.role = 'abteilungsverwaltung' and r.scope_unit_id = ${events.unitId}))`;
}

/** Termin richtet sich an einen der Mandanten (wie bei Neuigkeiten). */
function forTenants(ids: string[]) {
	return or(
		eq(events.allTenants, true),
		inArray(events.tenantId, ids),
		exists(
			db
				.select({ x: sql`1` })
				.from(eventTenants)
				.where(and(eq(eventTenants.eventId, events.id), inArray(eventTenants.tenantId, ids)))
		)
	)!;
}

// ---------------------------------------------------------------------------
// Lesen
// ---------------------------------------------------------------------------

const columns = {
	id: events.id,
	title: events.title,
	date: events.date,
	allDay: events.allDay,
	startTime: events.startTime,
	endTime: events.endTime,
	place: events.place,
	description: events.description,
	unitId: events.unitId,
	unitName: units.name,
	isHub: sql<boolean>`${units.type} = 'hub'`,
	unitType: units.type,
	unitTitle: units.title,
	tenantId: events.tenantId,
	tenantShort: tenants.shortName,
	/** Nur für das Team (Kap. 8.17) */
	teamScope: events.teamScope,
	terminal: events.terminal,
	updatedAt: events.updatedAt
};

export interface ListOptions {
	from: string;
	to: string;
	tenantIds: string[];
	q?: string | null;
	unitIds?: string[] | null;
	limit?: number;
}

export async function listEvents(p: Principal, o: ListOptions) {
	const q = o.q?.trim().slice(0, 100);
	const like = q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
	const rows = await db
		.select(columns)
		.from(events)
		.innerJoin(units, eq(units.id, events.unitId))
		.innerJoin(tenants, eq(tenants.id, events.tenantId))
		.where(
			and(
				gte(events.date, o.from),
				lte(events.date, o.to),
				forTenants([p.tenantId, ...o.tenantIds]),
				teamBedingung(p, events),
				o.unitIds ? inArray(events.unitId, o.unitIds.length ? o.unitIds : [GUID_NONE]) : undefined,
				like
					? or(ilike(events.title, like), ilike(events.place, like), ilike(units.name, like))
					: undefined
			)
		)
		.orderBy(asc(events.date), sql`${events.allDay} desc`, asc(events.startTime), asc(events.title))
		.limit(Math.min(o.limit ?? 500, 1000));
	const writable = new Set((await eventWritableUnits(p)).map((u) => u.id));
	// Abonnierte Hubs markieren (Kap. 8.8)
	const { subscribedHubIds } = await import('./hubs.ts');
	const abos = new Set(await subscribedHubIds(p));
	return rows.map((r) => ({
		...abdecken(p, r.teamScope, r),
		/** Art der Einheit fürs Schild, z. B. „Abteilung“ oder „Hub“ */
		art: unitTypeLabel({ type: r.unitType }),
		canEdit: writable.has(r.unitId),
		own: r.tenantId === p.tenantId,
		subscribed: abos.has(r.unitId)
	}));
}

/** Ein Termin (alle Angemeldeten; Kalender ist mandantenübergreifend lesbar). */
export async function getEvent(p: Principal, id: string) {
	if (!GUID.test(id)) return null;
	const [row] = await db
		.select(columns)
		.from(events)
		.innerJoin(units, eq(units.id, events.unitId))
		.innerJoin(tenants, eq(tenants.id, events.tenantId))
		.where(and(eq(events.id, id), teamBedingung(p, events)));
	if (!row) return null;
	const [targets, writable] = await Promise.all([
		db
			.select({ id: tenants.id, name: tenants.name })
			.from(eventTenants)
			.innerJoin(tenants, eq(tenants.id, eventTenants.tenantId))
			.where(eq(eventTenants.eventId, id)),
		eventWritableUnits(p)
	]);
	const [ev] = await db.select({ all: events.allTenants }).from(events).where(eq(events.id, id));
	return {
		...abdecken(p, row.teamScope, row),
		verdeckt: verdeckt(p, row.teamScope),
		allTenants: ev.all,
		targets,
		canEdit: writable.some((u) => u.id === row.unitId)
	};
}

/** Kommende interne Termine einer Abteilung für den Reiter „Intern“ (Kap. 8.17). */
export async function interneTermine(p: Principal, unitId: string) {
	if (!GUID.test(unitId)) return [];
	const today = berlinNow().date;
	const rows = await db
		.select({
			id: events.id,
			title: events.title,
			date: events.date,
			allDay: events.allDay,
			startTime: events.startTime,
			endTime: events.endTime,
			place: events.place,
			teamScope: events.teamScope
		})
		.from(events)
		.where(
			and(
				eq(events.unitId, unitId),
				isNotNull(events.teamScope),
				teamBedingung(p, events),
				gte(events.date, today),
				lt(events.date, addDays(today, 365))
			)
		)
		.orderBy(asc(events.date), asc(events.startTime))
		.limit(50);
	return rows.map(({ teamScope, ...r }) => abdecken(p, teamScope, r));
}

/** Startseite „Heute und morgen“. */
export async function todayAndTomorrow(p: Principal) {
	const today = berlinNow().date;
	const extra = await getCalendarTenants(p);
	return {
		today,
		items: await listEvents(p, {
			from: today,
			to: addDays(today, 1),
			tenantIds: extra,
			limit: 8
		})
	};
}

// ---------------------------------------------------------------------------
// Schreiben
// ---------------------------------------------------------------------------

export interface EventUnit {
	id: string;
	name: string;
	label: string;
	tenantId: string;
	isCentral: boolean;
	/** Intern eintragen möglich (Abteilung, Person gehört zum Team, Kap. 8.17) */
	intern: boolean;
}

/** Einheiten, für die die Person Termine anlegen darf. */
export async function eventWritableUnits(p: Principal): Promise<EventUnit[]> {
	const ids = [...eventUnitIds(p)];
	if (ids.length === 0) return [];
	const [rows, rules] = await Promise.all([
		db.select().from(units).where(inArray(units.id, ids)).orderBy(asc(units.name)),
		getContentRules()
	]);
	return rows
		.filter((u) => canWriteEvents(p, u) && mayCreateEvents(u, rules))
		.map((u) => ({
			id: u.id,
			name: u.name,
			label: unitTypeLabel(u),
			tenantId: u.tenantId,
			isCentral: u.isCentral,
			intern: u.type !== 'hub' && siehtIntern(p, u.id)
		}));
}

export interface SaveEventInput extends EventInput {
	unitId: string;
	allTenants: boolean;
	tenantIds: string[];
	/** Nur für das Team (Kap. 8.17) */
	teamScope?: 'mitglieder' | 'stamm' | null;
	/** Ohne Anmeldung am Infoterminal zeigen (Kap. 8.18); nie bei internen Terminen */
	terminal?: boolean;
}

export async function saveEvent(
	p: Principal,
	id: string | null,
	input: SaveEventInput
): Promise<{ ok: true; id: string } | { ok: false; errors: EventErrors }> {
	const writable = await eventWritableUnits(p);
	let warTerminal = false;
	if (id) {
		const [cur] = GUID.test(id)
			? await db
					.select({
						unitId: events.unitId,
						teamScope: events.teamScope,
						terminal: events.terminal,
						createdBy: events.createdBy
					})
					.from(events)
					.where(eq(events.id, id))
			: [];
		const internOk =
			!cur?.teamScope ||
			cur.createdBy === p.personId ||
			siehtIntern(p, cur.unitId, cur.teamScope === 'stamm' ? 'stamm' : 'mitglieder');
		if (!cur || !internOk || !writable.some((u) => u.id === cur.unitId))
			throw new CalendarError('Diesen Termin gibt es nicht oder du darfst ihn nicht ändern.');
		warTerminal = cur.terminal;
	}
	const errors = validateEvent(input);
	const unit = writable.find((u) => u.id === input.unitId);
	if (!unit) errors.unitId = 'Für diese Einheit darfst du keine Termine anlegen.';
	// Zielgruppe: nicht-zentrale Einheiten nur für den eigenen Mandanten
	const known = new Set((await allTenants()).map((t) => t.id));
	const selected = [...new Set(input.tenantIds)].filter((t) => known.has(t));
	const teamScope = input.teamScope ?? null;
	if (teamScope && unit && !unit.intern)
		errors.targets = 'Intern eintragen kann nur, wer selbst zum Team der Abteilung gehört.';
	// Intern: nur der eigene Mandant
	const central = (unit?.isCentral ?? false) && !teamScope;
	const all = central ? input.allTenants : false;
	if (central && !all && selected.length === 0)
		errors.targets = 'Wähl bitte mindestens einen Mandanten aus.';
	if (Object.keys(errors).length || !unit) return { ok: false, errors };

	const values = {
		unitId: unit.id,
		tenantId: unit.tenantId,
		title: input.title.trim(),
		date: input.date,
		allDay: input.allDay,
		startTime: input.allDay ? null : input.startTime,
		endTime: input.allDay || !input.endTime ? null : input.endTime,
		place: input.place.trim() || null,
		description: input.description.trim() || null,
		allTenants: all,
		teamScope,
		terminal: Boolean(input.terminal) && !teamScope,
		updatedBy: p.personId
	};
	const eventId = await db.transaction(async (tx) => {
		let eid = id;
		if (eid) await tx.update(events).set(values).where(eq(events.id, eid));
		else
			eid = (
				await tx
					.insert(events)
					.values({ ...values, createdBy: p.personId })
					.returning({ id: events.id })
			)[0].id;
		await tx.delete(eventTenants).where(eq(eventTenants.eventId, eid));
		if (central && !all)
			await tx
				.insert(eventTenants)
				.values(selected.map((tenantId) => ({ eventId: eid!, tenantId })));
		return eid;
	});
	// Ohne Anmeldung sichtbar machen (oder zurücknehmen) soll nachvollziehbar sein
	if (values.terminal !== warTerminal)
		await audit({
			category: 'admin',
			action: 'event.terminal',
			actorId: p.personId,
			tenantId: unit.tenantId,
			entityType: 'event',
			entityId: eventId,
			details: { unitId: unit.id, terminal: values.terminal }
		});
	return { ok: true, id: eventId };
}

export async function deleteEvent(p: Principal, id: string) {
	const ev = await getEvent(p, id);
	if (!ev?.canEdit)
		throw new CalendarError('Diesen Termin gibt es nicht oder du darfst ihn nicht löschen.');
	await db.delete(events).where(eq(events.id, id));
}

// ---------------------------------------------------------------------------
// Persönliches iCal-Abo
// ---------------------------------------------------------------------------

export const DEFAULT_FEED: CalendarFeedConfig = {
	tenants: [],
	departments: 'all',
	unitIds: [],
	hubs: 'mine'
};

function feedUrl(origin: string, token: string) {
	return `${origin}/ical/${token}.ics`;
}

export async function getFeed(p: Principal, origin: string) {
	const [row] = await db.select().from(calendarFeeds).where(eq(calendarFeeds.personId, p.personId));
	if (!row) return { config: DEFAULT_FEED, url: null, revokedAt: null, lastFetchedAt: null };
	const active = !row.revokedAt;
	return {
		config: row.config,
		url: active ? feedUrl(origin, new TextDecoder().decode(decryptSecret(row.tokenEnc))) : null,
		revokedAt: row.revokedAt,
		lastFetchedAt: row.lastFetchedAt
	};
}

async function cleanConfig(p: Principal, c: CalendarFeedConfig): Promise<CalendarFeedConfig> {
	const known = new Set((await allTenants()).map((t) => t.id));
	const tenantIds = [...new Set(c.tenants)].filter((t) => known.has(t) && t !== p.tenantId);
	const unitIds =
		c.departments === 'selected'
			? [...new Set(c.unitIds)].filter((u) => GUID.test(u)).slice(0, 200)
			: [];
	const departments = ['all', 'selected', 'none'].includes(c.departments) ? c.departments : 'all';
	const hubs = c.hubs === 'all' || c.hubs === 'none' ? c.hubs : 'mine';
	return { tenants: tenantIds, departments, unitIds, hubs };
}

function newToken() {
	const token = randomToken(32);
	return {
		tokenHash: sha256Hex(token),
		tokenEnc: encryptSecret(new TextEncoder().encode(token))
	};
}

/** Auswahl speichern; legt beim ersten Mal (oder nach Sperre) einen Link an. */
export async function saveFeed(p: Principal, config: CalendarFeedConfig) {
	const clean = await cleanConfig(p, config);
	const [row] = await db.select().from(calendarFeeds).where(eq(calendarFeeds.personId, p.personId));
	if (!row)
		await db.insert(calendarFeeds).values({ personId: p.personId, config: clean, ...newToken() });
	else if (row.revokedAt)
		await db
			.update(calendarFeeds)
			.set({
				config: clean,
				...newToken(),
				revokedAt: null,
				lastFetchedAt: null,
				createdAt: new Date()
			})
			.where(eq(calendarFeeds.personId, p.personId));
	else
		await db
			.update(calendarFeeds)
			.set({ config: clean })
			.where(eq(calendarFeeds.personId, p.personId));
}

/** Neuen Link erzeugen; der alte gilt sofort nicht mehr. */
export async function renewFeed(p: Principal) {
	const res = await db
		.update(calendarFeeds)
		.set({ ...newToken(), revokedAt: null, lastFetchedAt: null, createdAt: new Date() })
		.where(eq(calendarFeeds.personId, p.personId))
		.returning({ id: calendarFeeds.personId });
	if (!res.length) await saveFeed(p, DEFAULT_FEED);
}

export async function revokeFeed(p: Principal) {
	await db
		.update(calendarFeeds)
		.set({ revokedAt: new Date() })
		.where(and(eq(calendarFeeds.personId, p.personId), isNull(calendarFeeds.revokedAt)));
}

/** Einheiten (keine Hubs), die im Abo zur Auswahl stehen. */
export async function feedUnits(p: Principal, extraTenants: string[]) {
	const rows = await db
		.select({
			id: units.id,
			name: units.name,
			tenantId: units.tenantId,
			isCentral: units.isCentral,
			type: units.type
		})
		.from(units)
		.where(
			and(
				eq(units.hidden, false),
				sql`${units.type} <> 'hub'`,
				or(eq(units.isCentral, true), inArray(units.tenantId, [p.tenantId, ...extraTenants]))
			)
		)
		.orderBy(asc(units.name));
	return rows.map(({ id, name }) => ({ id, name }));
}

/**
 * Abruf des Abos ohne Anmeldung. Liefert die Termine (ohne Beschreibung)
 * oder null für unbekannte und gesperrte Links.
 */
export async function feedEvents(token: string) {
	if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
	const [row] = await db
		.select({
			feed: calendarFeeds,
			tenantId: persons.tenantId,
			status: persons.status,
			operator: locationOperators.locationId
		})
		.from(calendarFeeds)
		.innerJoin(persons, eq(persons.id, calendarFeeds.personId))
		.leftJoin(locationOperators, eq(locationOperators.personId, calendarFeeds.personId))
		.where(eq(calendarFeeds.tokenHash, sha256Hex(token)));
	// Unbekannt, gesperrt, Konto gesperrt oder Betreiber-Konto: nichts
	if (!row || row.feed.revokedAt || row.status === 'disabled' || row.operator) return null;

	const now = new Date();
	if (!row.feed.lastFetchedAt || now.getTime() - row.feed.lastFetchedAt.getTime() > 3600_000)
		await db
			.update(calendarFeeds)
			.set({ lastFetchedAt: now })
			.where(eq(calendarFeeds.personId, row.feed.personId));

	const c = row.feed.config;
	const hubMode = c.hubs ?? 'mine';
	if (c.departments === 'none' && hubMode === 'none') return [];
	const today = berlinNow(now).date;
	// Abteilungen (alles außer Hubs) und Hubs getrennt auswählbar
	const departments =
		c.departments === 'none'
			? sql`false`
			: c.departments === 'selected'
				? and(
						sql`${units.type} <> 'hub'`,
						inArray(events.unitId, c.unitIds.length ? c.unitIds : [GUID_NONE])
					)
				: sql`${units.type} <> 'hub'`;
	const hubs =
		hubMode === 'none'
			? sql`false`
			: hubMode === 'all'
				? sql`${units.type} = 'hub'`
				: and(
						sql`${units.type} = 'hub'`,
						or(
							sql`exists (select 1 from hub_subscriptions s where s.unit_id = ${units.id} and s.person_id = ${row.feed.personId})`,
							and(
								eq(units.mandatorySubscription, true),
								or(eq(units.isCentral, true), eq(units.tenantId, row.tenantId))
							)
						)
					);
	return db
		.select({
			id: events.id,
			title: events.title,
			date: events.date,
			allDay: events.allDay,
			startTime: events.startTime,
			endTime: events.endTime,
			place: events.place,
			sender: units.name,
			updatedAt: events.updatedAt
		})
		.from(events)
		.innerJoin(units, eq(units.id, events.unitId))
		.where(
			and(
				gte(events.date, addDays(today, -30)),
				lte(events.date, addDays(today, 365)),
				forTenants([row.tenantId, ...c.tenants]),
				isNull(units.archivedAt),
				teamFuerPerson(row.feed.personId),
				or(departments, hubs)
			)
		)
		.orderBy(asc(events.date), asc(events.startTime))
		.limit(2000);
}

// ---------------------------------------------------------------------------
// Löschfristen (Kap. 15)
// ---------------------------------------------------------------------------

/** Vergangene Termine nach 3 Monaten (einstellbar), Abo-Links nach 12 Monaten ohne Abruf. */
export async function calendarRetention(now = new Date()) {
	const months = await getRetention('events_months');
	await db
		.delete(events)
		.where(lt(events.date, sql`(current_date - make_interval(months => ${months}))::date`));
	await db
		.update(calendarFeeds)
		.set({ revokedAt: now })
		.where(
			and(
				isNull(calendarFeeds.revokedAt),
				lt(
					sql`coalesce(${calendarFeeds.lastFetchedAt}, ${calendarFeeds.createdAt})`,
					sql`now() - interval '12 months'`
				)
			)
		);
}

/** Globale Suche (Kap. 8.14): kommende Termine aus dem eigenen und den gewählten Mandanten. */
export async function searchEvents(p: Principal, tsq: string, limit = 20) {
	const document = doc(
		events.title,
		sql`coalesce(${events.place}, '') || ' ' || coalesce(${events.description}, '')`
	);
	const rows = await db
		.select({
			id: events.id,
			title: events.title,
			date: events.date,
			allDay: events.allDay,
			startTime: events.startTime,
			endTime: events.endTime,
			place: events.place,
			unitName: units.name,
			teamScope: events.teamScope
		})
		.from(events)
		.innerJoin(units, eq(units.id, events.unitId))
		.where(
			and(
				gte(events.date, berlinNow().date),
				forTenants([p.tenantId, ...(await getCalendarTenants(p))]),
				isNull(units.archivedAt),
				teamBedingung(p, events),
				matches(document, tsq),
				// Ansicht als …: interne Termine nur über den Titel finden
				p.ansicht
					? or(isNull(events.teamScope), matches(doc(events.title, sql`''`), tsq))
					: undefined
			)
		)
		.orderBy(asc(events.date), asc(events.startTime))
		.limit(limit);
	return rows.map(({ teamScope, ...r }) => abdecken(p, teamScope, r));
}
