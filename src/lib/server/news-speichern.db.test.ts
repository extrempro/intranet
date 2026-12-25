/**
 * Beitrag speichern (Kap. 8.1, 8.2): Anheften und Ablösen, dringende Meldungen,
 * Zielmandanten beim Bearbeiten, Rechte und Protokoll.
 * Läuft nur mit TEST_DATABASE_URL; eigene Datenbank <name>_newsspeichern.
 */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Principal } from './auth/access.ts';

const url = process.env.TEST_DATABASE_URL;
const T = {
	a: '00000000-0000-0000-0000-000000000001',
	b: '00000000-0000-0000-0000-000000000002'
};
const U = {
	technik: '00000000-0000-0000-0000-0000000000a1',
	lager: '00000000-0000-0000-0000-0000000000a2'
};
const P = {
	red: '00000000-0000-0000-0000-0000000000b1',
	schreibt: '00000000-0000-0000-0000-0000000000b2',
	liest: '00000000-0000-0000-0000-0000000000b3'
};
const DATEI = {
	eins: '00000000-0000-0000-0000-0000000000c1',
	zwei: '00000000-0000-0000-0000-0000000000c2',
	fremd: '00000000-0000-0000-0000-0000000000c3'
};
const TAG = 86_400_000;
const inTagen = (tage: number) => new Date(Date.now() + tage * TAG);

const entwurf = (o: object = {}) => ({
	unitId: U.technik,
	title: 'Wartung am Montag',
	bodyHtml: '<p>Text</p>',
	bodyText: 'Text',
	publishAt: new Date(Date.now() - 60_000),
	expiresAt: null,
	pinnedUntil: null,
	urgentUntil: null,
	urgentText: null,
	allTenants: false,
	tenantIds: [] as string[],
	replacePin: false,
	attachmentIds: [] as string[],
	...o
});

describe.skipIf(!url)('Beitrag speichern', () => {
	let dbmod: typeof import('./db/index.ts');
	let db: typeof import('./db/index.ts').db;
	let news: typeof import('./news.ts');
	let red: Principal;
	let schreibt: Principal;
	let liest: Principal;

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('./db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'newsspeichern');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		dbmod = await import('./db/index.ts');
		db = dbmod.db;
		const { runMigrations } = await import('./db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		const access = await import('./auth/access.ts');
		news = await import('./news.ts');
		await db.execute(sql`
			insert into tenants (id, name, short_name, is_main) values
				(${T.a}, 'Haus A', 'HA', true), (${T.b}, 'Haus B', 'HB', false)`);
		await db.execute(sql`
			insert into units (id, tenant_id, type, name, slug) values
				(${U.technik}, ${T.a}, 'abteilung', 'Technik', 'technik'),
				(${U.lager}, ${T.a}, 'abteilung', 'Lager', 'lager')`);
		await db.execute(sql`
			insert into persons (id, tenant_id, email, display_name, auth_source) values
				(${P.red}, ${T.a}, 'r@haus-a.example', 'Rita Redaktion', 'local'),
				(${P.schreibt}, ${T.a}, 's@haus-a.example', 'Sina Schreibt', 'local'),
				(${P.liest}, ${T.a}, 'l@haus-a.example', 'Lea Liest', 'local')`);
		await db.execute(sql`
			insert into role_assignments (person_id, role, scope) values (${P.red}, 'redaktion', 'all')`);
		await db.execute(sql`
			insert into unit_members (unit_id, person_id, may_write_news) values
				(${U.technik}, ${P.red}, true), (${U.technik}, ${P.schreibt}, true)`);
		red = await access.loadPrincipal({ id: P.red, tenantId: T.a });
		schreibt = await access.loadPrincipal({ id: P.schreibt, tenantId: T.a });
		liest = await access.loadPrincipal({ id: P.liest, tenantId: T.a });
	});

	beforeEach(async () => {
		await db.execute(sql`delete from news`);
	});

	afterAll(async () => {
		await dbmod?.closeDb();
	});

	/** Speichert und liefert die ID; scheitert bei Eingabefehlern */
	async function speichern(p: Principal, o: object = {}, id?: string): Promise<string> {
		const r = await news.saveNews(p, entwurf(o), '127.0.0.1', id);
		if (!r.ok) throw new Error(JSON.stringify(r.errors));
		return r.id;
	}
	async function zeile(id: string) {
		const [r] = await db.execute<Record<string, unknown>>(sql`select * from news where id = ${id}`);
		return r;
	}
	const ziele = async (id: string) =>
		(
			await db.execute<{ t: string }>(
				sql`select tenant_id as t from news_tenants where news_id = ${id} order by 1`
			)
		).map((r) => r.t);

	it('zweites Anheften derselben Einheit: Hinweis auf den ersten, Ablösen löst ihn', async () => {
		const erster = await speichern(schreibt, { title: 'Erster', pinnedUntil: inTagen(2) });
		const konflikt = await news.saveNews(
			schreibt,
			entwurf({ title: 'Zweiter', pinnedUntil: inTagen(3) }),
			'127.0.0.1'
		);
		expect(konflikt).toMatchObject({
			ok: false,
			pinConflict: { id: erster, title: 'Erster' },
			errors: { pinnedUntil: 'Technik hat schon einen angehefteten Beitrag: „Erster“.' }
		});
		const zweiter = await speichern(schreibt, {
			title: 'Zweiter',
			pinnedUntil: inTagen(3),
			replacePin: true
		});
		expect((await zeile(erster)).pinned_until).toBeNull();
		expect((await zeile(zweiter)).pinned_until).not.toBeNull();
	});

	it('Redaktion: eigene Grenze, der am frühesten endende Beitrag wird abgelöst', async () => {
		// Zählt nicht mit: von der Einheit angeheftet
		const einheit = await speichern(schreibt, { title: 'Einheit', pinnedUntil: inTagen(1) });
		const ids = [];
		for (const tage of [5, 2, 4])
			ids.push(
				await speichern(red, { title: `Tag ${tage}`, tenantIds: [T.a], pinnedUntil: inTagen(tage) })
			);
		const zuViel = { title: 'Tag 6', tenantIds: [T.a], pinnedUntil: inTagen(6) };
		expect(await news.saveNews(red, entwurf(zuViel), '127.0.0.1')).toMatchObject({
			ok: false,
			pinConflict: { id: ids[1], title: 'Tag 2' },
			errors: { pinnedUntil: 'Die Redaktion hat schon 3 angeheftete Beiträge.' }
		});
		const neu = await speichern(red, { ...zuViel, replacePin: true });
		expect((await zeile(neu)).pinned_by_editorial).toBe(true);
		expect((await zeile(ids[1])).pinned_until).toBeNull();
		for (const id of [einheit, ids[0], ids[2]])
			expect((await zeile(id)).pinned_until).not.toBeNull();
	});

	it('den eigenen angehefteten Beitrag bearbeiten ist kein Konflikt', async () => {
		const id = await speichern(schreibt, { pinnedUntil: inTagen(2) });
		await speichern(schreibt, { title: 'Neuer Titel', pinnedUntil: inTagen(3) }, id);
		expect((await zeile(id)).title).toBe('Neuer Titel');
	});

	it('Bearbeiten ohne Mandantenwahl: Zielmandanten der Redaktion bleiben erhalten', async () => {
		const zwei = await speichern(red, { tenantIds: [T.a, T.b] });
		await speichern(schreibt, { title: 'Korrigiert' }, zwei);
		expect(await ziele(zwei)).toEqual([T.a, T.b]);

		const alle = await speichern(red, { allTenants: true });
		await speichern(schreibt, { title: 'Korrigiert' }, alle);
		expect((await zeile(alle)).all_tenants).toBe(true);
		expect(await ziele(alle)).toEqual([]);
	});

	it('unbekannter Mandant wird abgelehnt', async () => {
		const r = await news.saveNews(
			red,
			entwurf({ tenantIds: ['00000000-0000-0000-0000-0000000000ff'] }),
			'127.0.0.1'
		);
		expect(r).toMatchObject({ ok: false, errors: { tenants: 'Unbekannter Mandant.' } });
	});

	it('Freigabe in der Vergangenheit: neu nicht, bei bestehenden Beiträgen schon', async () => {
		const gestern = { publishAt: inTagen(-1) };
		expect(await news.saveNews(schreibt, entwurf(gestern), '127.0.0.1')).toMatchObject({
			ok: false,
			errors: { publishAt: 'Die Freigabe darf nicht in der Vergangenheit liegen.' }
		});
		const id = await speichern(schreibt);
		await speichern(schreibt, gestern, id);
	});

	it('eine dringende Meldung je Einheit; abgelaufene Dringlichkeit bleibt beim Bearbeiten', async () => {
		await db.execute(sql`update units set may_post_urgent = true where id = ${U.technik}`);
		const dringend = { urgentUntil: inTagen(1), urgentText: ' Achtung ' };
		const id = await speichern(schreibt, dringend);
		expect((await zeile(id)).urgent_text).toBe('Achtung');
		expect(await news.saveNews(schreibt, entwurf(dringend), '127.0.0.1')).toMatchObject({
			ok: false,
			errors: { urgentUntil: /schon eine dringende Meldung/ }
		});
		await db.execute(
			sql`update news set publish_at = now() - interval '2 days', urgent_until = now() - interval '1 hour' where id = ${id}`
		);
		await speichern(schreibt, { title: 'Danach' }, id);
		const danach = await zeile(id);
		expect(danach.urgent_until).not.toBeNull();
		expect(danach.urgent_text).toBe('Achtung');
	});

	it('Anhänge: Reihenfolge, Entfernen löscht die Datei, fremde Uploads werden abgelehnt', async () => {
		for (const [id, von] of [
			[DATEI.eins, P.schreibt],
			[DATEI.zwei, P.schreibt],
			[DATEI.fremd, P.red]
		])
			await db.execute(sql`
				insert into files (id, name, kind, mime, size, key_enc, created_by)
				values (${id}, 'a.pdf', 'pdf', 'application/pdf', 1, 'x', ${von})`);
		const anhaenge = async (id: string) =>
			(
				await db.execute<{ f: string }>(
					sql`select file_id as f from news_attachments where news_id = ${id} order by position`
				)
			).map((r) => r.f);
		const id = await speichern(schreibt, { attachmentIds: [DATEI.zwei, DATEI.eins] });
		expect(await anhaenge(id)).toEqual([DATEI.zwei, DATEI.eins]);
		await speichern(schreibt, { attachmentIds: [DATEI.eins] }, id);
		expect(await anhaenge(id)).toEqual([DATEI.eins]);
		expect(await db.execute(sql`select 1 from files where id = ${DATEI.zwei}`)).toHaveLength(0);
		expect(
			await news.saveNews(schreibt, entwurf({ attachmentIds: [DATEI.fremd] }), '127.0.0.1')
		).toMatchObject({ ok: false, errors: { attachments: /nicht mehr verfügbar/ } });
	});

	it('ohne Recht: weder neu noch fremde Beiträge bearbeiten', async () => {
		await expect(news.saveNews(liest, entwurf(), '127.0.0.1')).rejects.toThrow(/nicht schreiben/);
		await expect(
			news.saveNews(schreibt, entwurf({ unitId: U.lager }), '127.0.0.1')
		).rejects.toThrow(/nicht schreiben/);
		// Beitrag einer anderen Einheit in die eigene ziehen
		const fremd = await speichern(red, { unitId: U.lager, tenantIds: [T.a] });
		await expect(news.saveNews(schreibt, entwurf(), '127.0.0.1', fremd)).rejects.toThrow(
			/nicht gefunden/
		);
		expect((await zeile(fremd)).unit_id).toBe(U.lager);
	});

	it('protokolliert Anlegen und Ändern ohne Inhalte', async () => {
		const id = await speichern(schreibt, { title: 'Geheimer Titel' });
		await speichern(schreibt, { title: 'Geheimer Titel 2' }, id);
		const log = await db.execute<{ action: string; details: object }>(
			sql`select action, details from audit_log where entity_id = ${id} order by action`
		);
		expect(log.map((l) => l.action)).toEqual(['news.create', 'news.update']);
		expect(JSON.stringify(log)).not.toContain('Geheim');
		expect(log[0].details).toMatchObject({ unitId: U.technik, pinned: false, unpinned: [] });
	});
});
