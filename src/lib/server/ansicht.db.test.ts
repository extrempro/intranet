/**
 * Ansicht als … (Kap. 14): System-Admins sehen das Intranet mit den Rechten
 * einer Person, nur lesend und ohne Persönliches; interne Inhalte nur mit Titel.
 * Läuft nur mit TEST_DATABASE_URL.
 */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { berlinNow } from '../canteen.ts';
import type { Principal } from './auth/access.ts';

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const ABT = '00000000-0000-0000-0000-0000000000a1';
const P = {
	admin: '00000000-0000-0000-0000-0000000000b1',
	admin2: '00000000-0000-0000-0000-0000000000b2',
	anna: '00000000-0000-0000-0000-0000000000b3',
	gesperrt: '00000000-0000-0000-0000-0000000000b4',
	betreiber: '00000000-0000-0000-0000-0000000000b5'
};
const ORDNER = '00000000-0000-0000-0000-0000000000c1';
const DATEI = '00000000-0000-0000-0000-0000000000c2';
const LOC = '00000000-0000-0000-0000-0000000000d1';

const entwurf = (o: object) => ({
	unitId: ABT,
	title: 'Dienstplan Dezember',
	bodyHtml: '<p>Schichtwechsel geheim</p>',
	bodyText: 'Schichtwechsel geheim',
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

describe.skipIf(!url)('Ansicht als …', () => {
	let db: typeof import('./db/index.ts').db;
	let dbmod: typeof import('./db/index.ts');
	let access: typeof import('./auth/access.ts');
	let ansicht: typeof import('./auth/ansicht.ts');
	let session: typeof import('./auth/session.ts');
	let news: typeof import('./news.ts');
	let cal: typeof import('./calendar.ts');
	const pr: Record<keyof typeof P, Principal> = {} as never;
	let annaAnsicht: Principal;

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('./db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'ansicht');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
		dbmod = await import('./db/index.ts');
		db = dbmod.db;
		const { runMigrations } = await import('./db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		access = await import('./auth/access.ts');
		ansicht = await import('./auth/ansicht.ts');
		session = await import('./auth/session.ts');
		news = await import('./news.ts');
		cal = await import('./calendar.ts');
		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus A', 'HA', true)`
		);
		await db.execute(sql`
			insert into persons (id, tenant_id, email, display_name, auth_source, status) values
				(${P.admin}, ${T}, 'a@haus-a.example', 'Ada Admin', 'local', 'active'),
				(${P.admin2}, ${T}, 'b@haus-a.example', 'Ben Admin', 'local', 'active'),
				(${P.anna}, ${T}, 'n@haus-a.example', 'Anna Team', 'local', 'active'),
				(${P.gesperrt}, ${T}, 'g@haus-a.example', 'Gil Gesperrt', 'local', 'active'),
				(${P.betreiber}, ${T}, 'k@haus-a.example', 'Kim Kantine', 'local', 'active')`);
		await db.execute(
			sql`update persons set status = 'disabled', disabled_at = now() where id = ${P.gesperrt}`
		);
		await db.execute(sql`
			insert into units (id, tenant_id, type, name, slug) values (${ABT}, ${T}, 'abteilung', 'Technik', 'technik')`);
		await db.execute(sql`
			insert into unit_members (unit_id, person_id, is_primary, may_write_news, may_write_events, may_write_documents) values
				(${ABT}, ${P.anna}, true, true, true, true)`);
		await db.execute(sql`
			insert into role_assignments (person_id, role, scope, scope_tenant_id, scope_unit_id) values
				(${P.admin}, 'system_admin', 'all', null, null),
				(${P.admin2}, 'system_admin', 'all', null, null)`);
		await db.execute(
			sql`insert into locations (id, tenant_id, name, hours) values (${LOC}, ${T}, 'Kantine', '[]')`
		);
		await db.execute(
			sql`insert into location_operators (person_id, location_id) values (${P.betreiber}, ${LOC})`
		);
		for (const [k, id] of Object.entries(P))
			pr[k as keyof typeof P] = await access.loadPrincipal({ id, tenantId: T });
		annaAnsicht = { ...pr.anna, ansicht: true };
	});

	afterAll(async () => {
		await dbmod?.closeDb();
	});

	it('nur System-Admins, nicht für sich selbst, andere Admins, gesperrte und Betreiber-Konten', async () => {
		const grund = (p: Principal, id: string) => ansicht.ansichtGrund(p, id);
		expect(await grund(pr.admin, P.anna)).toBeNull();
		expect(await grund(pr.anna, P.admin)).toMatch(/Nur System-Admins/);
		expect(await grund(pr.admin, P.admin)).toMatch(/selbst/);
		expect(await grund(pr.admin, P.admin2)).toMatch(/andere System-Admins/);
		expect(await grund(pr.admin, P.gesperrt)).toMatch(/gesperrte/);
		expect(await grund(pr.admin, P.betreiber)).toMatch(/Betreiber/);
		expect(await grund(pr.admin, 'keine-id')).toMatch(/nicht gefunden/);
	});

	it('Start und Ende: Sitzung, Protokoll und Benachrichtigung der Person', async () => {
		const { token } = await session.createSession(P.admin, 'local', { ip: '127.0.0.1' });
		const sid = session.hashToken(token);
		const jetzt = new Date();
		const r = await ansicht.ansichtStarten(
			{ ...pr.admin, name: 'Ada Admin' },
			sid,
			P.anna,
			'127.0.0.1',
			jetzt
		);
		expect(r.bis.getTime() - jetzt.getTime()).toBe(30 * 60_000);
		const s = await session.validateSession(token);
		expect(s?.person.id).toBe(P.admin);
		expect(s?.ansicht).toEqual({ personId: P.anna, bis: r.bis });

		const start = await db.execute<{ action: string; actor_id: string; entity_id: string }>(
			sql`select action, actor_id, entity_id from audit_log where action like 'ansicht.%' order by at`
		);
		expect([...start]).toMatchObject([
			{ action: 'ansicht.start', actor_id: P.admin, entity_id: P.anna }
		]);
		const benachrichtigung = await db.execute<{ title: string; detail: string }>(
			sql`select title, detail from notifications where person_id = ${P.anna} and topic = 'ansicht'`
		);
		const zeilen = [...benachrichtigung];
		expect(zeilen).toHaveLength(1);
		expect(zeilen[0].detail).toContain('Ada Admin');

		await ansicht.ansichtBeenden(sid, P.admin, { id: P.anna, tenantId: T }, 'beendet');
		expect((await session.validateSession(token))?.ansicht).toBeNull();
		const ende = await db.execute<{ action: string }>(
			sql`select action from audit_log where action = 'ansicht.ende'`
		);
		expect(ende.length).toBe(1);
	});

	it('nur ein Admin kann die Sitzung eines anderen nicht umstellen', async () => {
		const { token } = await session.createSession(P.admin2, 'local', {});
		await ansicht.ansichtStarten(
			{ ...pr.admin, name: 'Ada Admin' },
			session.hashToken(token),
			P.anna
		);
		expect((await session.validateSession(token))?.ansicht).toBeNull();
	});

	it('interne Beiträge: in der Ansicht nur der Titel, kein Text, keine Anhänge, kein Ausschnitt in der Suche', async () => {
		const intern = await news.saveNews(pr.anna, entwurf({ teamScope: 'mitglieder' }), '127.0.0.1');
		const offen = await news.saveNews(
			pr.anna,
			entwurf({ title: 'Sommerfest', bodyHtml: '<p>Grillen</p>', bodyText: 'Grillen' }),
			'127.0.0.1'
		);
		const iid = (intern as { id: string }).id;
		const oid = (offen as { id: string }).id;

		// Anna selbst sieht alles
		expect((await news.getNews(pr.anna, iid))?.bodyHtml).toContain('Schichtwechsel');

		const liste = await news.listNews(annaAnsicht, { unitIds: [ABT] });
		const i = liste.find((b) => b.id === iid)!;
		expect(i).toMatchObject({ title: 'Dienstplan Dezember', verdeckt: true, excerpt: '' });
		expect(liste.find((b) => b.id === oid)).toMatchObject({ verdeckt: false, excerpt: 'Grillen' });

		const b = await news.getNews(annaAnsicht, iid);
		expect(b).toMatchObject({ verdeckt: true, bodyHtml: '', attachments: [] });
		expect((await news.getNews(annaAnsicht, oid))?.bodyHtml).toContain('Grillen');

		// Suche: über den Titel gefunden, ohne Ausschnitt; über den Text nicht
		const { toTsQuery } = await import('../search.ts');
		const titel = await news.searchNews(annaAnsicht, toTsQuery('Dienstplan')!);
		expect(titel.map((x) => x.id)).toContain(iid);
		expect(titel.find((x) => x.id === iid)?.snippet).toBe('');
		const text = await news.searchNews(annaAnsicht, toTsQuery('Schichtwechsel')!);
		expect(text.map((x) => x.id)).not.toContain(iid);
		expect(
			(await news.searchNews(pr.anna, toTsQuery('Schichtwechsel')!)).map((x) => x.id)
		).toContain(iid);
	});

	it('interne Termine: nur Titel und Zeit', async () => {
		// Wie die Anwendung in deutscher Zeit, sonst scheitert der Test kurz nach Mitternacht
		const heute = berlinNow().date;
		await db.execute(sql`
			insert into events (id, tenant_id, unit_id, title, date, all_day, place, description, team_scope, created_by)
			values ('00000000-0000-0000-0000-0000000000e1', ${T}, ${ABT}, 'Teamfrühstück', ${heute}, true,
				'Raum 2', 'Bringt etwas mit', 'mitglieder', ${P.anna})`);
		const e = await cal.getEvent(annaAnsicht, '00000000-0000-0000-0000-0000000000e1');
		expect(e).toMatchObject({
			title: 'Teamfrühstück',
			place: null,
			description: null,
			verdeckt: true
		});
		const normal = await cal.getEvent(pr.anna, '00000000-0000-0000-0000-0000000000e1');
		expect(normal).toMatchObject({ place: 'Raum 2', verdeckt: false });
		const [t] = await cal.interneTermine(annaAnsicht, ABT);
		expect(t).toMatchObject({ title: 'Teamfrühstück', place: null });
	});

	it('Dateien in internen Ordnern: in der Ansicht kein Download', async () => {
		await db.execute(sql`
			insert into files (id, name, mime, kind, size, key_enc, created_by)
			values (${DATEI}, 'plan.pdf', 'application/pdf', 'pdf', 10, 'x', ${P.anna})`);
		await db.execute(
			sql`insert into unit_document_folders (id, unit_id, name, intern) values (${ORDNER}, ${ABT}, 'Team', true)`
		);
		await db.execute(
			sql`insert into unit_documents (unit_id, folder_id, file_id, title) values (${ABT}, ${ORDNER}, ${DATEI}, 'Plan')`
		);
		const { hubDateiErlaubt } = await import('./hub-inhalte.ts');
		expect(await hubDateiErlaubt(pr.anna, DATEI)).toBe(true);
		expect(await hubDateiErlaubt(annaAnsicht, DATEI)).toBe(false);
	});

	it('Pfade: persönliche Bereiche gesperrt, nur „Beenden“ und Abmelden als Aktion', () => {
		for (const p of ['/nachrichten', '/nachrichten/x', '/konto', '/konto/sicherheit', '/entwuerfe'])
			expect(ansicht.persoenlicherBereich(p), p).toBe(true);
		for (const p of ['/', '/neuigkeiten', '/kontakte', '/verwaltung'])
			expect(ansicht.persoenlicherBereich(p), p).toBe(false);
		expect(ansicht.erlaubteAktion('/ansicht', '?/beenden')).toBe(true);
		expect(ansicht.erlaubteAktion('/abmelden', '')).toBe(true);
		expect(ansicht.erlaubteAktion('/neuigkeiten/neu', '?/speichern')).toBe(false);
		expect(ansicht.erlaubteAktion('/ansicht', '?/anderes')).toBe(false);
	});
});
