/**
 * Neuigkeiten (Kap. 8.1, 8.2).
 *
 * Lesen läuft über scoped(): Row-Level Security trennt die Mandanten, die
 * Abfragen prüfen Zielgruppe, Freigabe und Ablauf zusätzlich. Schreiben
 * prüft das Recht im Code (canWriteNews) und läuft mit der Besitzer-Rolle.
 */
import {
	and,
	asc,
	desc,
	eq,
	gt,
	ilike,
	inArray,
	isNotNull,
	isNull,
	lte,
	ne,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import {
	effectiveTargets,
	newsState,
	ZONE,
	validateNews,
	type NewsDraft,
	type NewsErrors,
	type Zielmandanten
} from '../news.ts';
import { mayPostUrgent, unitTypeLabel } from '../roles.ts';
import { audit } from './audit.ts';
import {
	canSeeUnit,
	canWriteNews,
	editorialTenants,
	isEditorial,
	newsUnitIds,
	siehtIntern,
	teamBedingung,
	verdeckt,
	type Principal
} from './auth/access.ts';
import { db, scoped } from './db/index.ts';
import {
	files,
	news,
	newsAbsender as absender,
	newsAttachments,
	newsReactions,
	newsTenants,
	tenants,
	units,
	urgentDismissals
} from './db/schema.ts';
import { beschreibungenSpeichern } from './files/beschreibung.ts';
import { deleteStored, MAX_ATTACHMENTS, ownUnlinkedFiles } from './files/store.ts';
import { excerpt, htmlToText } from './html.ts';
import { bilderVerknuepfen, textMitBildern } from './textbilder.ts';
import { doc, headline, matches, rank } from './fts.ts';
import type { ContentRules } from '../rules-config.ts';
import { getContentRules } from './rules.ts';
import { lesezeit, tabellenVorschau } from './news-vorschau.ts';

export class NewsError extends Error {}

// ---------------------------------------------------------------------------
// Absender
// ---------------------------------------------------------------------------

export interface SenderUnit {
	id: string;
	name: string;
	label: string;
	tenantId: string;
	isCentral: boolean;
	/** Wählbare Zielmandanten (Kap. 8.1, 10) */
	zielMandanten: Zielmandanten;
	mayUrgent: boolean;
	/** Hub: Beiträge erscheinen unter „Aus den Hubs“, ohne Anheften und Dringend */
	isHub: boolean;
	/** Intern schreiben möglich: Teamgröße je Kreis (Kap. 8.17), sonst null */
	intern: { mitglieder: number; stamm: number } | null;
}

/**
 * Wohin die Person aus dieser Einheit schreiben darf: zentrale Einheiten an
 * alle; die Redaktion an die Mandanten, für die sie Redaktion ist (dazu der
 * eigene der Einheit); sonst nur an den Mandanten der Einheit.
 */
export function zielMandantenVon(
	p: Principal,
	u: { isCentral: boolean; tenantId: string }
): Zielmandanten {
	if (u.isCentral) return 'alle';
	const red = editorialTenants(p);
	if (red === 'alle') return 'alle';
	if (!red.length) return null;
	return [...new Set([u.tenantId, ...red])];
}

/** Einheiten, für die die Person schreiben darf (Kap. 5.2). */
/**
 * Teamgröße je Kreis für den Prüfdialog (Kap. 8.17): Mitglieder bzw. nur mit
 * dieser Stammabteilung, dazu Leitung und Stellvertretung.
 */
export async function teamGroesse(unitId: string) {
	const [r] = await db.execute<{ mitglieder: number; stamm: number }>(sql`
		with leute as (
			select m.person_id, m.is_primary from unit_members m
			join persons pe on pe.id = m.person_id and pe.status = 'active'
			where m.unit_id = ${unitId}
			union all
			select x.id, true from units u
			cross join lateral (values (u.lead_person_id), (u.second_lead_person_id), (u.deputy_person_id)) as x(id)
			where u.id = ${unitId} and x.id is not null
		)
		select count(distinct person_id)::int as mitglieder,
			count(distinct person_id) filter (where is_primary)::int as stamm
		from leute`);
	return { mitglieder: r?.mitglieder ?? 0, stamm: r?.stamm ?? 0 };
}

/** Darf die Person diesen Beitrag als Team-Mitglied sehen bzw. bearbeiten? */
function internErlaubt(
	p: Principal,
	row: { unitId: string; teamScope: string | null; createdBy: string | null }
) {
	return (
		!row.teamScope ||
		row.createdBy === p.personId ||
		siehtIntern(p, row.unitId, row.teamScope === 'stamm' ? 'stamm' : 'mitglieder')
	);
}

export async function writableUnits(p: Principal): Promise<SenderUnit[]> {
	const ids = [...newsUnitIds(p)];
	if (ids.length === 0) return [];
	const rows = await db
		.select({ unit: units, kbbUnitId: tenants.kbbUnitId })
		.from(units)
		.innerJoin(tenants, eq(tenants.id, units.tenantId))
		.where(inArray(units.id, ids))
		.orderBy(asc(units.name));
	const liste = rows
		.filter((r) => canWriteNews(p, r.unit))
		// Ruhende und archivierte Hubs schreiben nicht (Kap. 8.12)
		.filter((r) => !r.unit.archivedAt && !(r.unit.type === 'hub' && r.unit.restingSince));
	// Intern schreiben nur Abteilungen, und nur wer selbst zum Team gehört (Kap. 8.17)
	const intern = new Map<string, { mitglieder: number; stamm: number }>();
	for (const r of liste)
		if (r.unit.type !== 'hub' && siehtIntern(p, r.unit.id))
			intern.set(r.unit.id, await teamGroesse(r.unit.id));
	return liste.map((r) => ({
		id: r.unit.id,
		name: r.unit.name,
		label: unitTypeLabel(r.unit),
		tenantId: r.unit.tenantId,
		isCentral: r.unit.isCentral,
		zielMandanten: zielMandantenVon(p, r.unit),
		mayUrgent:
			r.unit.type !== 'hub' && mayPostUrgent({ ...r.unit, isKbb: r.kbbUnitId === r.unit.id }),
		isHub: r.unit.type === 'hub',
		intern: intern.get(r.unit.id) ?? null
	}));
}

// ---------------------------------------------------------------------------
// Lesen
// ---------------------------------------------------------------------------

export type NewsFilter = 'alle' | 'meine' | 'geplant';

export interface ListOptions {
	filter?: NewsFilter;
	from?: string | null;
	q?: string | null;
	limit?: number;
	/** Neuigkeiten ohne Hubs (Standard), nur Hubs oder bestimmte Einheiten */
	hubs?: 'exclude' | 'only';
	unitIds?: string[];
	/** Angeheftete (veröffentlichte) nur oder ohne sie; Standard: alle */
	angeheftet?: 'nur' | 'ohne';
	/** Nur nach Datum sortieren (Angeheftete nicht zuerst), z. B. für Monatsgruppen */
	nachDatum?: boolean;
	/** Interne Beiträge (Kap. 8.17): nur sie oder ohne sie; Standard: beide (soweit sichtbar) */
	intern?: 'nur' | 'ohne';
	/** Überspringen (Liste „ältere laden“) */
	offset?: number;
}

/** Höchstzahl je Abruf; lange Listen laden in Schritten nach (Kap. 6.7). */
export const NEWS_MAX = 500;

/** Sichtbar für Lesende: Zielgruppe passt, freigegeben, nicht abgelaufen. */
function readerVisible(p: Principal, writable: string[], editorial: boolean, now: Date): SQL {
	const targeted = or(
		eq(news.allTenants, true),
		sql`exists (select 1 from news_tenants nt where nt.news_id = ${news.id} and nt.tenant_id = ${p.tenantId})`
	)!;
	const own = writable.length ? inArray(news.unitId, writable) : sql`false`;
	const published = lte(news.publishAt, now);
	// Geplante sehen nur Schreibende der Einheit und die Redaktion (Kap. 8.1)
	const plannedOk = editorial ? sql`true` : own;
	return and(
		or(targeted, own),
		or(published, plannedOk),
		or(isNull(news.expiresAt), gt(news.expiresAt, now)),
		teamBedingung(p, news)
	)!;
}

const columns = {
	id: news.id,
	unitId: news.unitId,
	title: news.title,
	bodyText: news.bodyText,
	/** Ab der ersten Tabelle (für die Vorschau in Listen), sonst null */
	tableHtml: sql<
		string | null
	>`case when position('<table' in ${news.bodyHtml}) > 0 then substring(${news.bodyHtml} from position('<table' in ${news.bodyHtml}) for 8000) end`,
	/** Text ohne Tabellen für den Auszug (die Tabelle zeigt die Vorschau), sonst null */
	ohneTabellen: sql<
		string | null
	>`case when position('<table' in ${news.bodyHtml}) > 0 then regexp_replace(${news.bodyHtml}, '<table.*?</table>', ' ', 'g') end`,
	publishAt: news.publishAt,
	expiresAt: news.expiresAt,
	pinnedUntil: news.pinnedUntil,
	urgentUntil: news.urgentUntil,
	urgentText: news.urgentText,
	allTenants: news.allTenants,
	teamScope: news.teamScope,
	unitName: absender.name,
	unitSlug: absender.slug,
	unitType: absender.type,
	unitTitle: absender.title,
	unitTenantId: absender.tenantId,
	unitIsCentral: absender.isCentral
};

type Row = {
	id: string;
	unitId: string;
	title: string;
	bodyText: string;
	tableHtml: string | null;
	ohneTabellen: string | null;
	publishAt: Date;
	expiresAt: Date | null;
	pinnedUntil: Date | null;
	urgentUntil: Date | null;
	urgentText: string | null;
	allTenants: boolean;
	teamScope: 'mitglieder' | 'stamm' | null;
	unitName: string;
	unitSlug: string;
	unitType: 'geschaeftsfuehrung' | 'stabsstelle' | 'abteilung' | 'hub';
	unitTitle: string | null;
	unitTenantId: string;
	unitIsCentral: boolean;
};

async function decorate(p: Principal, rows: Row[], now: Date) {
	if (rows.length === 0) return [];
	const ids = rows.map((r) => r.id);
	const liste = sql.join(
		ids.map((id) => sql`${id}::uuid`),
		sql`, `
	);
	const [targets, counts, mine, rules, attachmentCounts, bilder] = await Promise.all([
		db
			.select({ newsId: newsTenants.newsId, name: tenants.name })
			.from(newsTenants)
			.innerJoin(tenants, eq(tenants.id, newsTenants.tenantId))
			.where(inArray(newsTenants.newsId, ids)),
		db
			.select({
				newsId: newsReactions.newsId,
				emoji: newsReactions.emoji,
				n: sql<number>`count(*)::int`
			})
			.from(newsReactions)
			.where(inArray(newsReactions.newsId, ids))
			.groupBy(newsReactions.newsId, newsReactions.emoji),
		db
			.select({ newsId: newsReactions.newsId, emoji: newsReactions.emoji })
			.from(newsReactions)
			.where(and(inArray(newsReactions.newsId, ids), eq(newsReactions.personId, p.personId))),
		getContentRules(),
		db
			.select({ newsId: newsAttachments.newsId, n: sql<number>`count(*)::int` })
			.from(newsAttachments)
			.where(inArray(newsAttachments.newsId, ids))
			.groupBy(newsAttachments.newsId),
		// Bilder je Beitrag: angehängte zuerst (in ihrer Reihenfolge), dann Bilder im Text
		db.execute<{ news_id: string; file_id: string; quelle: number }>(sql`
			select x.news_id, x.file_id, x.quelle from (
				select a.news_id, a.file_id, 0 as quelle, a.position as pos
					from news_attachments a join files f on f.id = a.file_id
					where a.news_id in (${liste}) and f.kind in ('jpeg', 'png', 'webp')
				union all
				select t.news_id, t.file_id, 1, 0 from text_images t where t.news_id in (${liste})
			) x order by x.news_id, x.quelle, x.pos`)
	]);
	const writable = newsUnitIds(p);
	return rows.map((r) => {
		const state = newsState(r, now);
		const tenantNames = targets.filter((t) => t.newsId === r.id).map((t) => t.name);
		// Ansicht als … (Kap. 14): interne Beiträge nur mit Titel
		const zu = verdeckt(p, r.teamScope);
		return {
			id: r.id,
			title: r.title,
			verdeckt: zu,
			excerpt: zu ? '' : excerpt(r.ohneTabellen === null ? r.bodyText : htmlToText(r.ohneTabellen)),
			publishAt: r.publishAt,
			expiresAt: r.expiresAt,
			pinnedUntil: state.pinned ? r.pinnedUntil : null,
			urgentUntil: r.urgentUntil,
			urgentText: r.urgentText,
			...state,
			sender: {
				id: r.unitId,
				// Seiten anderer Mandanten sind nicht erreichbar: dann ohne Link
				slug: canSeeUnit(p, { id: r.unitId, tenantId: r.unitTenantId, isCentral: r.unitIsCentral })
					? r.unitSlug
					: undefined,
				hub: r.unitType === 'hub',
				name: r.unitName,
				label: unitTypeLabel({ type: r.unitType, title: r.unitTitle })
			},
			// Intern (Kap. 8.17): Schild „Intern · Abteilung“
			intern: Boolean(r.teamScope),
			// Für alle: in Listen kein Schild, nur die Ausnahme wird gekennzeichnet
			fuerAlle: !r.teamScope && r.allTenants,
			audience: r.teamScope
				? `Intern · ${r.unitName}`
				: r.allTenants
					? 'Alle Mandanten'
					: tenantNames.length > 1
						? tenantNames.join(', ')
						: (tenantNames[0] ?? ''),
			canEdit: writable.has(r.unitId),
			attachmentCount: zu ? 0 : (attachmentCounts.find((a) => a.newsId === r.id)?.n ?? 0),
			vorschau: zu
				? vorschauVon([], null, '')
				: vorschauVon(
						bilder.filter((b) => b.news_id === r.id),
						r.tableHtml,
						r.bodyText
					),
			reactions: rules.reactions.map((emoji) => ({
				emoji,
				n: counts.find((c) => c.newsId === r.id && c.emoji === emoji)?.n ?? 0,
				mine: !p.ansicht && mine.some((m) => m.newsId === r.id && m.emoji === emoji)
			}))
		};
	});
}

/** Vorschau in Listen: bis zu drei Bilder, sonst die erste Tabelle; dazu Lesezeit */
function vorschauVon(
	bilder: { file_id: string; quelle: number }[],
	tableHtml: string | null,
	text: string
) {
	const bildIds = bilder.map((b) => b.file_id);
	return {
		bilder: bildIds.slice(0, 3).map((id) => `/dateien/${id}`),
		anzahlBilder: bildIds.length,
		/** Angehängte Bilder (zählen bei „Anhänge“ nicht noch einmal) */
		bilderImAnhang: bilder.filter((b) => Number(b.quelle) === 0).length,
		tabelle: bildIds.length ? null : tabellenVorschau(tableHtml),
		hatTabelle: Boolean(tableHtml),
		minuten: lesezeit(text)
	};
}

export type NewsItem = Awaited<ReturnType<typeof decorate>>[number];

/** Bedingungen für Listen von Beiträgen (gemeinsam für Liste, Zähler und Monate). */
function listConds(p: Principal, opts: ListOptions, now: Date): SQL[] {
	const writable = [...newsUnitIds(p)];
	const editorial = isEditorial(p);
	const conds: SQL[] = [readerVisible(p, writable, editorial, now)];

	if (opts.filter === 'meine') {
		const mineUnits = p.memberships.map((m) => m.unitId);
		conds.push(mineUnits.length ? inArray(news.unitId, mineUnits) : sql`false`);
	}
	if (opts.filter === 'geplant') conds.push(gt(news.publishAt, now));
	if (opts.from) conds.push(eq(news.unitId, opts.from));
	if (opts.unitIds)
		conds.push(opts.unitIds.length ? inArray(news.unitId, opts.unitIds) : sql`false`);
	else if (opts.hubs === 'only') conds.push(sql`${absender.type} = 'hub'`);
	else conds.push(sql`${absender.type} <> 'hub'`);
	// Archivierte Hubs sind nirgends mehr sichtbar
	conds.push(isNull(absender.archivedAt));
	// Hinter den Kulissen hat eine eigene Seite (Kap. 8.4)
	conds.push(eq(news.channel, 'news'));
	const q = opts.q?.trim().slice(0, 100);
	if (q) {
		const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
		conds.push(or(ilike(news.title, like), ilike(news.bodyText, like))!);
	}
	const jetzt = now.toISOString();
	const angeheftet = sql`(${news.pinnedUntil} > ${jetzt}::timestamptz and ${news.publishAt} <= ${jetzt}::timestamptz)`;
	if (opts.angeheftet === 'nur') conds.push(angeheftet);
	if (opts.angeheftet === 'ohne') conds.push(sql`not coalesce(${angeheftet}, false)`);
	if (opts.intern === 'nur') conds.push(isNotNull(news.teamScope));
	if (opts.intern === 'ohne') conds.push(isNull(news.teamScope));
	return conds;
}

export async function listNews(p: Principal, opts: ListOptions = {}) {
	const now = new Date();
	const conds = listConds(p, opts, now);
	const rows = await scoped(p, (tx) =>
		tx
			.select(columns)
			.from(news)
			.innerJoin(absender, eq(absender.id, news.unitId))
			.where(and(...conds))
			.orderBy(
				...(opts.nachDatum ? [] : [desc(sql`(${news.pinnedUntil} > now())`)]),
				desc(news.publishAt),
				desc(news.id)
			)
			.limit(Math.min(opts.limit ?? 50, NEWS_MAX))
			.offset(Math.max(0, opts.offset ?? 0))
	);
	return decorate(p, rows, now);
}

/**
 * Anzahl je Monat (Europe/Berlin) für Zähler und Monatsüberschriften
 * langer Listen, neueste zuerst; „gesamt“ ist die Summe.
 */
export async function newsMonths(
	p: Principal,
	opts: ListOptions = {}
): Promise<{ gesamt: number; monate: { monat: string; n: number }[] }> {
	const now = new Date();
	const conds = listConds(p, opts, now);
	// Zeitzone als fester Text, sonst zählt GROUP BY sie als anderen Parameter
	const monat = sql<string>`to_char(${news.publishAt} at time zone ${sql.raw(`'${ZONE}'`)}, 'YYYY-MM')`;
	const rows = await scoped(p, (tx) =>
		tx
			.select({ monat, n: sql<number>`count(*)::int` })
			.from(news)
			.innerJoin(absender, eq(absender.id, news.unitId))
			.where(and(...conds))
			.groupBy(monat)
			.orderBy(desc(monat))
	);
	return { gesamt: rows.reduce((s, r) => s + r.n, 0), monate: rows };
}

/**
 * Neue Neuigkeiten seit „since“ (Zähler in der Navigation): sichtbar,
 * veröffentlicht, nicht aus Hubs und nicht Hinter den Kulissen.
 */
export async function countNewNews(p: Principal, since: Date): Promise<number> {
	const now = new Date();
	const writable = [...newsUnitIds(p)];
	const [row] = await scoped(p, (tx) =>
		tx
			.select({ n: sql<number>`count(*)::int` })
			.from(news)
			.innerJoin(absender, eq(absender.id, news.unitId))
			.where(
				and(
					readerVisible(p, writable, isEditorial(p), now),
					lte(news.publishAt, now),
					gt(news.publishAt, since),
					sql`${absender.type} <> 'hub'`,
					isNull(absender.archivedAt),
					eq(news.channel, 'news')
				)
			)
	);
	return row?.n ?? 0;
}

export async function getNews(p: Principal, id: string) {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
	const now = new Date();
	const writable = [...newsUnitIds(p)];
	const [row] = await scoped(p, (tx) =>
		tx
			.select({ ...columns, bodyHtml: news.bodyHtml })
			.from(news)
			.innerJoin(absender, eq(absender.id, news.unitId))
			.where(
				and(
					eq(news.id, id),
					eq(news.channel, 'news'),
					readerVisible(p, writable, isEditorial(p), now)
				)
			)
	);
	if (!row) return null;
	const [item] = await decorate(p, [row], now);
	if (item.verdeckt) return { ...item, bodyHtml: '', attachments: [] };
	return { ...item, bodyHtml: row.bodyHtml, attachments: await attachmentsOf(id) };
}

/** Welche der Beiträge die Person sehen darf und schon veröffentlicht sind (z. B. Umfragen auf der Startseite). */
export async function visibleNewsIds(p: Principal, ids: string[]): Promise<Set<string>> {
	if (!ids.length) return new Set();
	const now = new Date();
	const writable = [...newsUnitIds(p)];
	const rows = await scoped(p, (tx) =>
		tx
			.select({ id: news.id })
			.from(news)
			.where(
				and(
					inArray(news.id, ids),
					eq(news.channel, 'news'),
					lte(news.publishAt, now),
					readerVisible(p, writable, isEditorial(p), now)
				)
			)
	);
	return new Set(rows.map((r) => r.id));
}

/** Absender, die in der sichtbaren Liste vorkommen (Filter „Von: …“). */
export async function senders(p: Principal, opts: ListOptions = {}) {
	const now = new Date();
	const conds = listConds(p, { ...opts, q: null, from: null, angeheftet: undefined }, now);
	const rows = await scoped(p, (tx) =>
		tx
			.selectDistinct({ id: absender.id, name: absender.name })
			.from(news)
			.innerJoin(absender, eq(absender.id, news.unitId))
			.where(and(...conds))
	);
	return rows.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/** Aktive dringende Meldungen für das Banner, ohne zugeklappte. */
export async function urgentForBanner(p: Principal) {
	const now = new Date();
	const rows = await scoped(p, (tx) =>
		tx
			.select(columns)
			.from(news)
			.innerJoin(absender, eq(absender.id, news.unitId))
			.where(
				and(
					readerVisible(p, [], false, now),
					gt(news.urgentUntil, now),
					sql`not exists (select 1 from urgent_dismissals d where d.news_id = ${news.id} and d.person_id = ${p.personId})`
				)
			)
			.orderBy(desc(news.publishAt))
	);
	return rows.map((r) => ({
		id: r.id,
		title: r.title,
		text: r.urgentText ?? '',
		until: r.urgentUntil!,
		sender: r.unitName,
		audience: r.allTenants ? 'Alle Mandanten' : ''
	}));
}

export async function attachmentsOf(newsId: string) {
	return db
		.select({
			id: files.id,
			name: files.name,
			size: files.size,
			kind: files.kind,
			description: files.description
		})
		.from(newsAttachments)
		.innerJoin(files, eq(files.id, newsAttachments.fileId))
		.where(eq(newsAttachments.newsId, newsId))
		.orderBy(asc(newsAttachments.position));
}

/** Angaben zu Anhängen für das erneute Anzeigen des Formulars (nur eigene oder dieses Beitrags). */
export async function describeAttachments(p: Principal, ids: string[], newsId?: string) {
	const valid = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
	if (!valid.length) return [];
	const rows = await db
		.select({
			id: files.id,
			name: files.name,
			size: files.size,
			kind: files.kind,
			description: files.description,
			createdBy: files.createdBy,
			newsId: newsAttachments.newsId
		})
		.from(files)
		.leftJoin(newsAttachments, eq(newsAttachments.fileId, files.id))
		.where(inArray(files.id, valid));
	return valid
		.map((id) => rows.find((r) => r.id === id))
		.filter(
			(r) => r && ((newsId && r.newsId === newsId) || (!r.newsId && r.createdBy === p.personId))
		)
		.map((r) => ({
			id: r!.id,
			name: r!.name,
			size: r!.size,
			kind: r!.kind,
			description: r!.description
		}));
}

/** Zu welchem (sichtbaren) Beitrag gehört die Datei? Für den Download. */
export async function newsOfFile(p: Principal, fileId: string) {
	if (!/^[0-9a-f-]{36}$/i.test(fileId)) return null;
	const [link] = await db
		.select({ newsId: newsAttachments.newsId })
		.from(newsAttachments)
		.where(eq(newsAttachments.fileId, fileId));
	if (!link) return null;
	const beitrag = await getNews(p, link.newsId);
	return beitrag && !beitrag.verdeckt ? link.newsId : null;
}

// ---------------------------------------------------------------------------
// Schreiben
// ---------------------------------------------------------------------------

export interface SaveInput extends NewsDraft {
	unitId: string;
	bodyHtml: string;
	/** Bestehenden angehefteten Beitrag der Einheit ablösen. */
	replacePin: boolean;
	/** Anhänge in Reihenfolge: behaltene und neu hochgeladene Datei-IDs. */
	attachmentIds: string[];
	/** Ohne Anmeldung am Infoterminal zeigen (Kap. 8.18); nie bei internen Beiträgen */
	terminal?: boolean;
	/** Bildbeschreibungen je Datei-ID */
	descriptions?: Map<string, string>;
}

/**
 * Prüft die Anhänge: vorhandene dieses Beitrags oder eigene, noch nicht
 * verknüpfte Uploads. Liefert zusätzlich die zu löschenden alten Anhänge.
 */
async function checkAttachments(p: Principal, ids: string[], newsId: string | undefined) {
	const wanted = [...new Set(ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
	if (wanted.length > MAX_ATTACHMENTS)
		return { error: `Höchstens ${MAX_ATTACHMENTS} Anhänge je Beitrag.` };
	const current = newsId
		? (
				await db
					.select({ fileId: newsAttachments.fileId })
					.from(newsAttachments)
					.where(eq(newsAttachments.newsId, newsId))
			).map((r) => r.fileId)
		: [];
	const fresh = wanted.filter((id) => !current.includes(id));
	if (fresh.length) {
		const ok = await ownUnlinkedFiles(p.personId, fresh);
		if (ok.length !== fresh.length)
			return { error: 'Ein Anhang ist nicht mehr verfügbar. Lade ihn bitte erneut hoch.' };
	}
	return { wanted, removed: current.filter((id) => !wanted.includes(id)) };
}

export type SaveResult =
	| { ok: true; id: string }
	| { ok: false; errors: NewsErrors; pinConflict?: { id: string; title: string } };

async function loadSender(p: Principal, unitId: string): Promise<SenderUnit> {
	const sender = (await writableUnits(p)).find((u) => u.id === unitId);
	if (!sender) throw new NewsError('Für diese Einheit darfst du nicht schreiben.');
	return sender;
}

type Beitragszeile = typeof news.$inferSelect;
type Zielmandantenwahl = { allTenants: boolean; tenantIds: string[] };

/** Bestehender Beitrag zum Ändern: nur mit Recht für den bisherigen Absender */
async function beitragZumAendern(p: Principal, newsId: string): Promise<Beitragszeile> {
	const [beitrag] = await db.select().from(news).where(eq(news.id, newsId));
	if (!beitrag || !newsUnitIds(p).has(beitrag.unitId))
		throw new NewsError('Beitrag nicht gefunden.');
	return beitrag;
}

/** Interne Beiträge (Kap. 8.17) und Hubs (Kap. 8.3): weder anheften noch dringend */
function entwurfVon(input: SaveInput, sender: SenderUnit, bodyText: string): NewsDraft {
	return sender.isHub || input.teamScope
		? { ...input, bodyText, pinnedUntil: null, urgentUntil: null, urgentText: null }
		: { ...input, bodyText };
}

/** Andere noch laufende dringende Meldungen derselben Einheit */
async function andereDringende(unitId: string, now: Date, newsId?: string): Promise<number> {
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(news)
		.where(
			and(
				eq(news.unitId, unitId),
				gt(news.urgentUntil, now),
				newsId ? ne(news.id, newsId) : undefined
			)
		);
	return n;
}

/** Prüft die Eingaben (ohne Mandanten, Anheften und Anhänge, die eigene Abfragen brauchen). */
async function eingabenPruefen(
	p: Principal,
	draft: NewsDraft,
	sender: SenderUnit,
	regeln: ContentRules,
	now: Date,
	existing?: Beitragszeile
): Promise<NewsErrors> {
	const errors = validateNews(draft, {
		now,
		zielMandanten: sender.zielMandanten,
		unitTenantId: sender.tenantId,
		unitMayPostUrgent: sender.mayUrgent,
		pinMaxDays: regeln.pinMaxDays,
		urgentMaxDays: regeln.urgentMaxDays,
		otherActiveUrgent: await andereDringende(sender.id, now, existing?.id),
		urgentPerUnit: regeln.urgentPerUnit
	});
	if (draft.teamScope) {
		if (sender.isHub) errors.tenants = 'Nur Abteilungen können intern schreiben.';
		else if (!siehtIntern(p, sender.id))
			errors.tenants = 'Intern schreiben kann nur, wer selbst zum Team gehört.';
		else delete errors.tenants;
	}
	// Freigabe in der Vergangenheit nur bei bestehenden Beiträgen
	if (!existing && draft.publishAt && draft.publishAt.getTime() < now.getTime() - 5 * 60_000) {
		errors.publishAt = 'Die Freigabe darf nicht in der Vergangenheit liegen.';
	}
	return errors;
}

/**
 * An welche Mandanten der Beitrag geht. Ohne eigene Mandantenwahl bleiben die
 * Zielmandanten eines bestehenden Beitrags erhalten (z. B. von der Redaktion an
 * mehrere Mandanten gerichtet).
 */
async function zielmandantenFuer(
	draft: NewsDraft,
	sender: SenderUnit,
	existing?: Beitragszeile
): Promise<Zielmandantenwahl> {
	const nurEigener = { allTenants: false, tenantIds: [sender.tenantId] };
	if (draft.teamScope) return nurEigener;
	if (existing && !sender.zielMandanten && existing.unitId === sender.id) {
		if (existing.allTenants) return { allTenants: true, tenantIds: [] };
		const bisher = await db
			.select({ tenantId: newsTenants.tenantId })
			.from(newsTenants)
			.where(eq(newsTenants.newsId, existing.id));
		return bisher.length
			? { allTenants: false, tenantIds: bisher.map((r) => r.tenantId) }
			: nurEigener;
	}
	return effectiveTargets(draft, {
		zielMandanten: sender.zielMandanten,
		unitTenantId: sender.tenantId
	});
}

async function alleMandantenBekannt(tenantIds: string[]): Promise<boolean> {
	if (!tenantIds.length) return true;
	const bekannt = await db
		.select({ id: tenants.id })
		.from(tenants)
		.where(inArray(tenants.id, tenantIds));
	return bekannt.length === tenantIds.length;
}

/**
 * Anheften ist je Absender begrenzt, die Redaktion hat eine eigene Grenze (Kap. 8.1).
 * Ist kein Platz: mit „ablösen“ die IDs der zu lösenden Beiträge, sonst der
 * Beitrag, der im Weg ist, und die Meldung dazu.
 */
async function platzZumAnheften(
	redaktion: boolean,
	sender: SenderUnit,
	regeln: ContentRules,
	abloesen: boolean,
	now: Date,
	newsId?: string
): Promise<{
	loesen: string[];
	konflikt?: { id: string; title: string };
	fehler?: string;
}> {
	const angeheftet = await db
		.select({
			id: news.id,
			title: news.title,
			unitId: news.unitId,
			vonRedaktion: news.pinnedByEditorial
		})
		.from(news)
		.where(and(gt(news.pinnedUntil, now), newsId ? ne(news.id, newsId) : undefined))
		.orderBy(asc(news.pinnedUntil));
	const relevant = angeheftet.filter((x) =>
		redaktion ? x.vonRedaktion : x.unitId === sender.id && !x.vonRedaktion
	);
	const grenze = redaktion ? regeln.pinEditorial : regeln.pinPerSender;
	if (relevant.length < grenze) return { loesen: [] };
	// Die am frühesten endenden lösen, bis Platz ist
	if (abloesen) return { loesen: relevant.slice(0, relevant.length - grenze + 1).map((x) => x.id) };
	const [erster] = relevant;
	return {
		loesen: [],
		konflikt: { id: erster.id, title: erster.title },
		fehler: redaktion
			? `Die Redaktion hat schon ${grenze} angeheftete Beiträge.`
			: `${sender.name} hat schon einen angehefteten Beitrag: „${erster.title}“.`
	};
}

/** Abgelaufene Dringlichkeit bleibt beim Bearbeiten erhalten („War dringend bis …“). */
function dringlichkeitVon(draft: NewsDraft, now: Date, existing?: Beitragszeile) {
	if (existing?.urgentUntil && existing.urgentUntil <= now && !draft.urgentUntil)
		return { urgentUntil: existing.urgentUntil, urgentText: existing.urgentText };
	return {
		urgentUntil: draft.urgentUntil,
		urgentText: draft.urgentUntil ? draft.urgentText!.trim() : null
	};
}

/** Schreibt den geprüften Beitrag mit Zielmandanten, Anhängen und Bildern in einem Schritt. */
async function beitragSchreiben(
	p: Principal,
	newsId: string | undefined,
	beitrag: {
		werte: Omit<typeof news.$inferInsert, 'id' | 'createdBy'>;
		tenantIds: string[];
		/** Angeheftete Beiträge, die dieser ablöst */
		loesen: string[];
		anhaenge: string[];
		beschreibungen: SaveInput['descriptions'];
		bilder: Awaited<ReturnType<typeof textMitBildern>>['bilder'];
	}
): Promise<string> {
	const { werte, tenantIds, loesen, anhaenge, beschreibungen, bilder } = beitrag;
	return db.transaction(async (tx) => {
		if (loesen.length)
			await tx
				.update(news)
				.set({ pinnedUntil: null, pinnedByEditorial: false })
				.where(inArray(news.id, loesen));
		let id: string;
		if (newsId) {
			id = newsId;
			await tx.update(news).set(werte).where(eq(news.id, id));
			await tx.delete(newsTenants).where(eq(newsTenants.newsId, id));
		} else {
			const [zeile] = await tx
				.insert(news)
				.values({ ...werte, createdBy: p.personId })
				.returning({ id: news.id });
			id = zeile.id;
		}
		if (tenantIds.length)
			await tx.insert(newsTenants).values(tenantIds.map((tenantId) => ({ newsId: id, tenantId })));
		await tx.delete(newsAttachments).where(eq(newsAttachments.newsId, id));
		if (anhaenge.length)
			await tx
				.insert(newsAttachments)
				.values(anhaenge.map((fileId, position) => ({ newsId: id, fileId, position })));
		await beschreibungenSpeichern(tx, anhaenge, beschreibungen);
		await bilderVerknuepfen(tx, { art: 'news', id }, bilder);
		return id;
	});
}

/**
 * Beitrag anlegen oder (mit newsId) ändern: Rechte prüfen, Eingaben prüfen,
 * speichern, protokollieren. Eingabefehler kommen gesammelt zurück; fehlt das
 * Recht, wirft die Funktion einen NewsError.
 */
export async function saveNews(
	p: Principal,
	input: SaveInput,
	ip: string,
	newsId?: string
): Promise<SaveResult> {
	const sender = await loadSender(p, input.unitId);
	const regeln = await getContentRules();
	const now = new Date();
	const existing = newsId ? await beitragZumAendern(p, newsId) : undefined;
	const text = await textMitBildern(p, input.bodyHtml, { art: 'news', id: newsId });
	if (existing && !internErlaubt(p, existing)) throw new NewsError('Beitrag nicht gefunden.');

	const bodyText = htmlToText(text.html);
	const draft = entwurfVon(input, sender, bodyText);
	const errors = await eingabenPruefen(p, draft, sender, regeln, now, existing);

	const ziele = await zielmandantenFuer(draft, sender, existing);
	if (!(await alleMandantenBekannt(ziele.tenantIds))) errors.tenants = 'Unbekannter Mandant.';

	const redaktion = isEditorial(p);
	const platz =
		draft.pinnedUntil && !errors.pinnedUntil
			? await platzZumAnheften(redaktion, sender, regeln, input.replacePin, now, newsId)
			: { loesen: [] };
	if (platz.fehler) errors.pinnedUntil = platz.fehler;

	if (text.fehler && !errors.body) errors.body = text.fehler;
	const anhaenge = await checkAttachments(p, input.attachmentIds, newsId);
	if ('error' in anhaenge) errors.attachments = anhaenge.error;

	if (Object.keys(errors).length > 0 || 'error' in anhaenge)
		return { ok: false, errors, pinConflict: platz.konflikt };

	const teamScope = input.teamScope ?? null;
	const werte = {
		unitId: sender.id,
		tenantId: sender.tenantId,
		title: draft.title.trim(),
		bodyHtml: text.html,
		bodyText,
		publishAt: draft.publishAt!,
		expiresAt: draft.expiresAt,
		allTenants: ziele.allTenants,
		teamScope,
		terminal: Boolean(input.terminal) && !teamScope,
		pinnedUntil: draft.pinnedUntil,
		pinnedByEditorial: Boolean(draft.pinnedUntil) && redaktion,
		...dringlichkeitVon(draft, now, existing),
		updatedBy: p.personId
	};
	const id = await beitragSchreiben(p, newsId, {
		werte,
		tenantIds: ziele.tenantIds,
		loesen: platz.loesen,
		anhaenge: anhaenge.wanted,
		beschreibungen: input.descriptions,
		bilder: text.bilder
	});
	// Entfernte Anhänge sofort löschen (Schlüssel und Datei, Kap. 15)
	await deleteStored(anhaenge.removed);

	await audit({
		category: 'admin',
		action: newsId ? 'news.update' : 'news.create',
		actorId: p.personId,
		tenantId: sender.tenantId,
		entityType: 'news',
		entityId: id,
		// Keine Inhalte protokollieren (Kap. 14)
		details: {
			unitId: sender.id,
			urgent: Boolean(werte.urgentUntil),
			pinned: Boolean(werte.pinnedUntil),
			terminal: werte.terminal,
			unpinned: platz.loesen,
			attachments: anhaenge.wanted.length,
			attachmentsRemoved: anhaenge.removed.length
		},
		ip
	});
	return { ok: true, id };
}

/** Rohdaten zum Bearbeiten. */
export async function newsForEdit(p: Principal, id: string) {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
	const [row] = await db.select().from(news).where(eq(news.id, id));
	if (!row || !newsUnitIds(p).has(row.unitId) || !internErlaubt(p, row)) return null;
	const targets = await db
		.select({ tenantId: newsTenants.tenantId })
		.from(newsTenants)
		.where(eq(newsTenants.newsId, id));
	return {
		...row,
		tenantIds: targets.map((t) => t.tenantId),
		attachments: await attachmentsOf(id)
	};
}

export async function deleteNews(p: Principal, id: string, ip: string) {
	const [row] = await db
		.select({
			unitId: news.unitId,
			tenantId: news.tenantId,
			teamScope: news.teamScope,
			createdBy: news.createdBy
		})
		.from(news)
		.where(eq(news.id, id));
	if (!row || !newsUnitIds(p).has(row.unitId) || !internErlaubt(p, row))
		throw new NewsError('Beitrag nicht gefunden.');
	const fileIds = (
		await db
			.select({ fileId: newsAttachments.fileId })
			.from(newsAttachments)
			.where(eq(newsAttachments.newsId, id))
	).map((r) => r.fileId);
	await db.delete(news).where(eq(news.id, id));
	await deleteStored(fileIds);
	await audit({
		category: 'admin',
		action: 'news.delete',
		actorId: p.personId,
		tenantId: row.tenantId,
		entityType: 'news',
		entityId: id,
		ip
	});
}

// ---------------------------------------------------------------------------
// Reaktionen und Banner
// ---------------------------------------------------------------------------

/** Setzt, wechselt oder entfernt die eigene Reaktion. */
export async function react(p: Principal, newsId: string, emoji: string) {
	if (!(await getNews(p, newsId))) throw new NewsError('Beitrag nicht gefunden.');
	await toggleReaction(p, newsId, emoji);
}

/** Reaktion setzen, wechseln oder (gleiche noch einmal) entfernen. Sichtbarkeit prüft der Aufrufer. */
export async function toggleReaction(p: Principal, newsId: string, emoji: string) {
	const rules = await getContentRules();
	if (!rules.reactions.includes(emoji)) throw new NewsError('Unbekannte Reaktion.');
	const [current] = await db
		.select({ emoji: newsReactions.emoji })
		.from(newsReactions)
		.where(and(eq(newsReactions.newsId, newsId), eq(newsReactions.personId, p.personId)));
	if (current?.emoji === emoji) {
		await db
			.delete(newsReactions)
			.where(and(eq(newsReactions.newsId, newsId), eq(newsReactions.personId, p.personId)));
	} else {
		await db
			.insert(newsReactions)
			.values({ newsId, personId: p.personId, emoji })
			.onConflictDoUpdate({
				target: [newsReactions.newsId, newsReactions.personId],
				set: { emoji }
			});
	}
}

export async function dismissUrgent(p: Principal, newsId: string) {
	if (!(await getNews(p, newsId))) throw new NewsError('Beitrag nicht gefunden.');
	await db.insert(urgentDismissals).values({ newsId, personId: p.personId }).onConflictDoNothing();
}

/** Globale Suche (Kap. 8.14): sichtbare Neuigkeiten und Hub-Beiträge. */
export async function searchNews(p: Principal, tsq: string, limit = 20) {
	const now = new Date();
	const document = doc(news.title, news.bodyText);
	return scoped(p, (tx) =>
		tx
			.select({
				id: news.id,
				title: news.title,
				publishAt: news.publishAt,
				unitName: absender.name,
				isHub: sql<boolean>`${absender.type} = 'hub'`,
				// Ansicht als … (Kap. 14): bei internen Beiträgen kein Ausschnitt
				snippet: p.ansicht
					? sql<string>`case when ${news.teamScope} is null then ${headline(news.bodyText, tsq)} else '' end`
					: headline(news.bodyText, tsq)
			})
			.from(news)
			.innerJoin(absender, eq(absender.id, news.unitId))
			.where(
				and(
					readerVisible(p, [...newsUnitIds(p)], isEditorial(p), now),
					lte(news.publishAt, now),
					isNull(absender.archivedAt),
					eq(news.channel, 'news'),
					matches(document, tsq),
					// Ansicht als …: interne Beiträge nur über den Titel finden
					p.ansicht ? or(isNull(news.teamScope), matches(doc(news.title, sql`''`), tsq)) : undefined
				)
			)
			.orderBy(desc(rank(document, tsq)), desc(news.publishAt))
			.limit(limit)
	);
}
