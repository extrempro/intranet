/**
 * Überwachung (Kap. 14.2): /status mit Token und der Alarm bei Zustandswechseln.
 * Läuft nur mit TEST_DATABASE_URL; eigene Datenbank <name>_alarm.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const ADMIN = '00000000-0000-0000-0000-0000000000a1';
const NORMAL = '00000000-0000-0000-0000-0000000000a2';
const TOKEN = 'z'.repeat(48);

type Get = (e: { request: Request; getClientAddress: () => string }) => Promise<Response>;

describe.skipIf(!url)('Überwachung und Alarm', () => {
	let db: typeof import('./db/index.ts').db;
	let alarm: typeof import('./alarm.ts');
	let GET: Get;

	const abfrage = (auth?: string, ip = '192.0.2.10') =>
		GET({
			request: new Request('http://localhost/status', {
				headers: auth ? { authorization: auth } : {}
			}),
			getClientAddress: () => ip
		});

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('./db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'alarm');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		process.env.FILES_DIR = mkdtempSync(join(tmpdir(), 'alarm-dateien-'));
		delete process.env.BACKUP_DIR;
		db = (await import('./db/index.ts')).db;
		const { runMigrations } = await import('./db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus', 'H', true)`
		);
		await db.execute(sql`
			insert into persons (id, tenant_id, email, display_name, auth_source) values
				(${ADMIN}, ${T}, 'admin@example.org', 'Admin', 'local'),
				(${NORMAL}, ${T}, 'normal@example.org', 'Normal', 'local')`);
		await db.execute(sql`
			insert into role_assignments (person_id, role, scope, scope_tenant_id, scope_unit_id) values
				(${ADMIN}, 'system_admin', 'all', null, null)`);
		alarm = await import('./alarm.ts');
		GET = (await import('../../routes/status/+server.ts')).GET as unknown as Get;
	});

	const glocke = async (wer: string) =>
		(
			await db.execute<{ title: string }>(
				sql`select title from notifications where person_id = ${wer} and topic = 'system' order by created_at`
			)
		).map((r) => r.title);

	it('ohne STATUS_TOKEN gibt es /status nicht (404)', async () => {
		delete process.env.STATUS_TOKEN;
		expect((await abfrage(`Bearer ${TOKEN}`)).status).toBe(404);
		process.env.STATUS_TOKEN = 'zu-kurz';
		expect((await abfrage('Bearer zu-kurz')).status).toBe(404);
	});

	it('falscher oder fehlender Token: 401 ohne Inhalt, im Protokoll', async () => {
		process.env.STATUS_TOKEN = TOKEN;
		for (const auth of [undefined, 'Bearer falsch', `Basic ${TOKEN}`, TOKEN]) {
			const r = await abfrage(auth, '192.0.2.20');
			expect(r.status).toBe(401);
			expect(r.headers.get('www-authenticate')).toBe('Bearer');
			expect(await r.text()).toBe('');
		}
		const [{ n }] = await db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'status.denied'`
		);
		expect(n).toBe(4);
	});

	it('nach 10 Fehlversuchen gesperrt, auch mit richtigem Token (429)', async () => {
		for (let i = 0; i < 10; i++) await abfrage('Bearer falsch', '192.0.2.30');
		const r = await abfrage(`Bearer ${TOKEN}`, '192.0.2.30');
		expect(r.status).toBe(429);
		expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0);
		// andere Adresse nicht betroffen
		expect((await abfrage(`Bearer ${TOKEN}`, '192.0.2.31')).status).not.toBe(429);
	});

	it('richtiger Token: JSON ohne Personendaten, nicht im Cache', async () => {
		const r = await abfrage(`Bearer ${TOKEN}`, '192.0.2.40');
		expect(r.headers.get('content-type')).toMatch(/^application\/json/);
		expect(r.headers.get('cache-control')).toBe('no-store');
		const z = await r.json();
		expect(z.schema).toBe(1);
		// keine Sicherung eingerichtet; der Speicher hängt von der Testmaschine ab
		expect(['warnung', 'fehler']).toContain(z.gesamt);
		expect(r.status).toBe(z.gesamt === 'fehler' ? 503 : 200);
		expect(z.pruefungen.datenbank.stufe).toBe('ok');
		expect(z.pruefungen.migrationen.stufe).toBe('ok');
		expect(z.pruefungen.sicherung.stufe).toBe('warnung');
		const text = JSON.stringify(z);
		expect(text).not.toContain('example.org');
		expect(text).not.toContain('Admin');
	});

	it('mehr als 30 Abfragen je Minute: 429', async () => {
		let letzte = 0;
		for (let i = 0; i < 31; i++) letzte = (await abfrage(`Bearer ${TOKEN}`, '192.0.2.50')).status;
		expect(letzte).toBe(429);
	});

	it('Alarm: Meldung nur beim Wechsel, nur an System-Admins', async () => {
		// Speicher hängt von der Testmaschine ab und bleibt hier außen vor
		const ohneSpeicher = (l: string[]) => l.filter((x) => !/speicher|Speicher/.test(x));
		const erster = await alarm.pruefeAlarm();
		expect(ohneSpeicher(erster.map((w) => w.name))).toEqual(['sicherung']);
		expect(ohneSpeicher(await glocke(ADMIN))).toEqual([
			'Warnung: Sicherung. Keine Sicherung eingerichtet.'
		]);
		expect(await glocke(NORMAL)).toEqual([]);
		const anzahl = ohneSpeicher(await glocke(ADMIN)).length;
		// gleicher Zustand: nichts Neues
		expect(ohneSpeicher((await alarm.pruefeAlarm()).map((w) => w.name))).toEqual([]);
		expect(ohneSpeicher(await glocke(ADMIN))).toHaveLength(anzahl);
	});

	it('Alarm: Entwarnung, wenn das Problem weg ist', async () => {
		// Stand so setzen, als wären die Migrationen vorher kaputt gewesen
		await db.execute(sql`
			update settings set value = jsonb_set(value, '{migrationen}', '"fehler"') where key = 'alarm_stand'`);
		const w = await alarm.pruefeAlarm();
		expect(w.map((x) => x.name)).toEqual(['migrationen']);
		expect(await glocke(ADMIN)).toContain('Entwarnung: Migrationen wieder in Ordnung.');
	});

	it('Alarm: bestehender Fehler höchstens einmal am Tag erinnert', async () => {
		await db.execute(sql`
			update settings set value = jsonb_set(value, '{migrationen}', '"ok"') where key = 'alarm_stand'`);
		// Migrationen künstlich unvollständig: eingespielte Einträge vorübergehend entfernen
		await db.execute(sql`create temporary table m as select * from drizzle.__drizzle_migrations`);
		await db.execute(
			sql`delete from drizzle.__drizzle_migrations where id = (select max(id) from drizzle.__drizzle_migrations)`
		);
		try {
			const w = await alarm.pruefeAlarm();
			expect(w.map((x) => x.name)).toContain('migrationen');
			await alarm.pruefeAlarm();
			await alarm.pruefeAlarm();
			const titel = await glocke(ADMIN);
			expect(titel.filter((t) => t.startsWith('Fehler: Migrationen'))).toHaveLength(1);
			expect(
				titel.filter((t) => t === 'Fehler besteht weiter: Migrationen. Details unter System.')
			).toHaveLength(1);
		} finally {
			await db.execute(
				sql`insert into drizzle.__drizzle_migrations select * from m where id not in (select id from drizzle.__drizzle_migrations)`
			);
		}
	});

	it('Alarm-Adresse: leer erlaubt, sonst gültige Adresse', () => {
		expect(alarm.pruefeAdresse('  ')).toEqual({ adresse: null });
		expect(alarm.pruefeAdresse(' it@example.com ')).toEqual({ adresse: 'it@example.com' });
		expect(alarm.pruefeAdresse('keine adresse')).toHaveProperty('fehler');
		expect(alarm.pruefeAdresse('a@b.de\nBcc: x@y.de')).toHaveProperty('fehler');
		expect(alarm.pruefeAdresse('a@b.de, c@d.de')).toHaveProperty('fehler');
	});
});
