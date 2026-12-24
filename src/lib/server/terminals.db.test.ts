/**
 * Infoterminals (Kap. 8.18): Kopplung, Mandant, Haken und was ein Gerät ohne
 * Anmeldung nie sehen darf. Läuft nur mit TEST_DATABASE_URL.
 */
import type { Cookies } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Principal } from './auth/access.ts';
import type { TerminalGeraet } from './auth/terminal.ts';

const url = process.env.TEST_DATABASE_URL;
const id = (s: string) => `00000000-0000-4000-8000-${s.padStart(12, '0')}`;
const A = id('1');
const B = id('2');
const ABT = id('a1');
const KBB = id('a2');
const KBB_B = id('a3');
const ORT_A = id('c1');
const ORT_B = id('c2');

function keks() {
	const werte = new Map<string, string>();
	const cookies = {
		set: (k: string, v: string) => void werte.set(k, v),
		delete: (k: string) => void werte.delete(k),
		get: (k: string) => werte.get(k)
	} as unknown as Cookies;
	return { cookies, token: () => werte.get('__Host-intranet-terminal') };
}

describe.skipIf(!url)('Infoterminals', () => {
	let dbmod: typeof import('./db/index.ts');
	let db: typeof import('./db/index.ts').db;
	let auth: typeof import('./auth/terminal.ts');
	let t: typeof import('./terminals.ts');
	const admin: Principal = {
		personId: id('b1'),
		tenantId: A,
		roles: [{ role: 'mandanten_admin', scope: 'tenant', scopeTenantId: A, scopeUnitId: null }],
		memberships: []
	};
	const geraet = (tenantId: string, locationId: string | null = null): TerminalGeraet => ({
		id: id('f1'),
		tenantId,
		locationId,
		name: 'Test'
	});

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('./db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'terminals');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
		dbmod = await import('./db/index.ts');
		db = dbmod.db;
		const { runMigrations } = await import('./db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		auth = await import('./auth/terminal.ts');
		t = await import('./terminals.ts');
		await db.execute(sql`insert into tenants (id, name, short_name, is_main) values
			(${A}, 'Haus A', 'HA', true), (${B}, 'Haus B', 'HB', false)`);
		await db.execute(sql`insert into persons (id, tenant_id, email, display_name, auth_source) values
			(${id('b1')}, ${A}, 'a@haus-a.example', 'Ina Beispiel', 'local')`);
		await db.execute(sql`insert into units (id, tenant_id, type, name, slug) values
			(${ABT}, ${A}, 'abteilung', 'Technik', 'technik'),
			(${KBB}, ${A}, 'abteilung', 'KBB A', 'kbb-a'),
			(${KBB_B}, ${B}, 'abteilung', 'KBB B', 'kbb-b')`);
		await db.execute(sql`update tenants set kbb_unit_id = ${KBB} where id = ${A}`);
		await db.execute(sql`update tenants set kbb_unit_id = ${KBB_B} where id = ${B}`);
		await db.execute(sql`insert into locations (id, tenant_id, name, hours, contact) values
			(${ORT_A}, ${A}, 'Kantine A', '[]', 'Ina Beispiel'), (${ORT_B}, ${B}, 'Kantine B', '[]', null)`);

		const beitrag = (n: string, titel: string, o: Record<string, unknown> = {}) => {
			const w = { terminal: true, publish: '-1 hour', expires: null, team: null, all: false, ...o };
			return db.execute(sql`insert into news
				(id, unit_id, tenant_id, title, body_html, body_text, publish_at, expires_at, terminal, team_scope, all_tenants)
				values (${id(n)}, ${ABT}, ${A}, ${titel}, '<p>Text <a href="https://example.com">Link</a></p>', 'Text',
					now() + ${w.publish}::interval, now() + ${w.expires}::interval, ${w.terminal}, ${w.team}, ${w.all})`);
		};
		await beitrag('d1', 'Frei');
		await beitrag('d2', 'Ohne Haken', { terminal: false });
		await beitrag('d3', 'Geplant', { publish: '1 day' });
		await beitrag('d4', 'Abgelaufen', { expires: '-1 minute' });
		await beitrag('d5', 'Intern', { terminal: false, team: 'mitglieder' });
		await beitrag('d6', 'Für alle', { all: true });
		await db.execute(sql`insert into news_tenants (news_id, tenant_id)
			select id, ${A} from news where not all_tenants`);

		await db.execute(sql`insert into events (id, unit_id, tenant_id, title, date, all_day, terminal, team_scope) values
			(${id('e1')}, ${ABT}, ${A}, 'Führung', current_date + 2, true, true, null),
			(${id('e2')}, ${ABT}, ${A}, 'Ohne Haken', current_date + 2, true, false, null),
			(${id('e3')}, ${ABT}, ${A}, 'Vorbei', current_date - 3, true, true, null)`);

		for (const n of ['71', '72', '73', '74', '75', '76'])
			await db.execute(sql`insert into files (id, name, mime, kind, size, key_enc)
				values (${id(n)}, ${n}, 'application/pdf', ${n >= '75' ? 'png' : 'pdf'}, 1, 'x')`);
		await db.execute(sql`insert into plans (id, unit_id, title, valid_from, valid_until, file_id, terminal) values
			(${id('81')}, ${KBB}, 'Woche', current_date - 1, current_date + 3, ${id('71')}, true),
			(${id('82')}, ${KBB}, 'Ohne Haken', current_date, current_date + 3, ${id('72')}, false),
			(${id('83')}, ${KBB}, 'Archiv', current_date - 20, current_date - 10, ${id('73')}, true),
			(${id('84')}, ${KBB_B}, 'Haus B', current_date, current_date + 3, ${id('74')}, true)`);
		await db.execute(sql`insert into news_attachments (news_id, file_id, position) values
			(${id('d1')}, ${id('75')}, 0), (${id('d2')}, ${id('76')}, 0)`);
	});

	afterAll(async () => {
		await dbmod?.closeDb();
	});

	it('zeigt nur freigegebene, veröffentlichte, gültige Inhalte des eigenen Mandanten', async () => {
		const a = await t.terminalStart(geraet(A, ORT_A));
		expect(a.beitraege.map((b) => b.title).sort()).toEqual(['Frei', 'Für alle']);
		expect(a.termine.map((e) => e.title)).toEqual(['Führung']);
		expect(a.plaene.map((p) => p.title)).toEqual(['Woche']);
		expect(a.kantine?.name).toBe('Kantine A');
		// „Kontakt“ kann einen Namen enthalten
		expect(JSON.stringify(a)).not.toContain('Ina Beispiel');

		const b = await t.terminalStart(geraet(B));
		expect(b.beitraege.map((x) => x.title)).toEqual(['Für alle']);
		expect(b.termine).toEqual([]);
		expect(b.plaene.map((p) => p.title)).toEqual(['Haus B']);
		expect(b.kantine).toBeNull();
	});

	it('direkter Aufruf gesperrter Inhalte und Dateien geht nicht', async () => {
		const a = geraet(A, ORT_A);
		for (const n of ['d2', 'd3', 'd4', 'd5'])
			expect(await t.terminalBeitrag(a, id(n)), n).toBeNull();
		expect(await t.terminalTermin(a, id('e2'))).toBeNull();
		expect(await t.terminalPlan(a, id('82'))).toBeNull();
		expect(await t.terminalPlan(a, id('84'))).toBeNull();
		expect(await t.terminalPlan(a, "x' or 1=1")).toBeNull();
		expect(await t.terminalDateiErlaubt(a, id('71'))).toBe(true);
		expect(await t.terminalDateiErlaubt(a, id('75'))).toBe(true);
		for (const n of ['72', '73', '74', '76'])
			expect(await t.terminalDateiErlaubt(a, id(n)), n).toBe(false);
	});

	it('Beitrag am Terminal enthält keine Links', async () => {
		const b = await t.terminalBeitrag(geraet(A), id('d1'));
		expect(b?.html).toBe('<p>Text Link</p>');
		expect(b?.bilder).toHaveLength(1);
	});

	it('die Datenbank erzwingt es: ohne Mandant leer, Tabellen für die App-Rolle gesperrt, intern nie mit Haken', async () => {
		const leer = await dbmod.scoped({ tenantId: '', personId: '' }, (tx) =>
			tx.execute(sql`select id from terminal_beitraege union all select id from terminal_termine
				union all select id from terminal_plaene union all select file_id from terminal_dateien`)
		);
		expect(leer.length).toBe(0);
		for (const tabelle of ['terminals', 'plans', 'events'])
			await expect(
				dbmod.scoped({ tenantId: A, personId: '' }, (tx) =>
					tx.execute(sql.raw(`select 1 from ${tabelle}`))
				),
				tabelle
			).rejects.toThrow();
		await expect(
			db.execute(sql`update news set terminal = true where id = ${id('d5')}`)
		).rejects.toThrow();
		await expect(
			db.execute(sql`update events set team_scope = 'stamm' where id = ${id('e1')}`)
		).rejects.toThrow();
	});

	it('Kopplung: Code gilt einmal, das neue Gerät löst das alte ab, Entfernen sperrt sofort', async () => {
		const neu = await t.terminalAnlegen(
			admin,
			{ tenantId: A, locationId: ORT_A, name: 'Eingang' },
			'127.0.0.1'
		);
		const g1 = keks();
		expect(await auth.terminalKoppeln('FALSC-HCODE', g1.cookies, '127.0.0.1')).toBe(false);
		expect(g1.token()).toBeUndefined();
		// Kleinschreibung und Leerzeichen sind erlaubt
		expect(await auth.terminalKoppeln(` ${neu.code.toLowerCase()} `, g1.cookies, '127.0.0.1')).toBe(
			true
		);
		const alt = g1.token()!;
		expect(await auth.terminalPruefen(alt, g1.cookies)).toMatchObject({
			tenantId: A,
			locationId: ORT_A
		});
		expect(await auth.terminalKoppeln(neu.code, keks().cookies, '127.0.0.1')).toBe(false);
		// Weder Code noch Token stehen im Klartext in der Datenbank
		const [zeile] = await db.execute<{ id: string; j: string }>(
			sql`select id, row_to_json(terminals)::text as j from terminals where name = 'Eingang'`
		);
		expect(zeile.j).not.toContain(alt);

		const zweiter = await t.terminalNeuerCode(admin, zeile.id, '127.0.0.1');
		expect(await auth.terminalPruefen(alt, g1.cookies)).not.toBeNull();
		const g2 = keks();
		expect(await auth.terminalKoppeln(zweiter.code, g2.cookies, '127.0.0.1')).toBe(true);
		expect(await auth.terminalPruefen(alt, g1.cookies)).toBeNull();
		await t.terminalEntfernen(admin, zeile.id, '127.0.0.1');
		expect(await auth.terminalPruefen(g2.token()!, g2.cookies)).toBeNull();
	});

	it('90 Tage ohne Kontakt: neu koppeln', async () => {
		const neu = await t.terminalAnlegen(admin, { tenantId: A, locationId: '', name: 'Ruht' }, '');
		const g = keks();
		expect(await auth.terminalKoppeln(neu.code, g.cookies, '')).toBe(true);
		const zuletzt = (tage: number) =>
			db.execute(
				sql`update terminals set last_seen_at = now() - make_interval(days => ${tage}) where name = 'Ruht'`
			);
		await zuletzt(89);
		expect(await auth.terminalPruefen(g.token()!, g.cookies)).not.toBeNull();
		await zuletzt(91);
		expect(await auth.terminalPruefen(g.token()!, g.cookies)).toBeNull();
	});

	it('Freitexte der Kantine und Protokoll beim Termin', async () => {
		await db.execute(sql`update locations set note = 'Notiz Ina Beispiel' where id = ${ORT_A}`);
		await db.execute(sql`insert into location_closures (location_id, from_date, until_date, announce_days, reason)
			values (${ORT_A}, current_date - 1, current_date + 1, 0, 'Grund Ina Beispiel'),
				(${ORT_A}, current_date + 3, current_date + 4, 7, 'Grund Ina Beispiel')`);
		const s = await t.terminalSpeiseplan(geraet(A, ORT_A), null);
		expect(s?.kantine.activeClosure).not.toBeNull();
		expect(s?.kantine.announced).toHaveLength(1);
		expect(JSON.stringify(s)).not.toContain('Ina Beispiel');

		const { saveEvent } = await import('./calendar.ts');
		const pflege: Principal = {
			...admin,
			roles: [
				{ role: 'abteilungsverwaltung', scope: 'unit', scopeTenantId: null, scopeUnitId: ABT }
			]
		};
		const termin = {
			unitId: ABT,
			title: 'Mit Haken',
			date: '2099-01-01',
			allDay: true,
			startTime: '',
			endTime: '',
			place: '',
			description: '',
			allTenants: false,
			tenantIds: []
		};
		const r = await saveEvent(pflege, null, { ...termin, terminal: true });
		if (!r.ok) throw new Error(JSON.stringify(r.errors));
		await saveEvent(pflege, r.id, { ...termin, terminal: true });
		await saveEvent(pflege, r.id, { ...termin, terminal: false });
		const p = await db.execute<{ t: string }>(sql`select details->>'terminal' as t from audit_log
			where action = 'event.terminal' and entity_id = ${r.id} order by at`);
		expect(p.map((x) => x.t)).toEqual(['true', 'false']);
	});

	it('abgelaufener Code gilt nicht', async () => {
		const neu = await t.terminalAnlegen(
			admin,
			{ tenantId: A, locationId: '', name: 'Alt' },
			'127.0.0.1'
		);
		await db.execute(
			sql`update terminals set code_expires_at = now() - interval '1 second' where name = 'Alt'`
		);
		expect(await auth.terminalKoppeln(neu.code, keks().cookies, '127.0.0.1')).toBe(false);
	});

	it('Verwaltung nur im eigenen Mandanten, ohne Recht gar nicht', async () => {
		const eingabe = { tenantId: B, locationId: '', name: 'Fremd' };
		await expect(t.terminalAnlegen(admin, eingabe, '')).rejects.toThrow(t.TerminalFehler);
		await expect(
			t.terminalAnlegen(admin, { tenantId: A, locationId: ORT_B, name: 'Fremder Ort' }, '')
		).rejects.toThrow('gehört nicht');
		await db.execute(
			sql`insert into terminals (id, tenant_id, name) values (${id('f2')}, ${B}, 'In B')`
		);
		await expect(t.terminalEntfernen(admin, id('f2'), '')).rejects.toThrow(t.TerminalFehler);
		await expect(t.terminalNeuerCode(admin, id('f2'), '')).rejects.toThrow(t.TerminalFehler);
		expect((await t.terminalVerwaltung(admin)).geraete.map((g) => g.name)).not.toContain('In B');
		const ohne = { ...admin, roles: [] };
		expect((await t.terminalVerwaltung(ohne)).geraete).toEqual([]);
		await expect(t.terminalAnlegen(ohne, { ...eingabe, tenantId: A }, '')).rejects.toThrow();
	});
});
