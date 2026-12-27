/**
 * Wartezeit nach Fehlversuchen: gleicher Ablauf für jede eingegebene Adresse. Läuft nur mit TEST_DATABASE_URL; eigene Datenbank <name>_wartezeit.
 */
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it, vi } from 'vitest';

// Zählt die Aufrufe und rechnet weiter wie sonst
const argon2 = vi.hoisted(() => ({ verify: vi.fn() }));
vi.mock('@node-rs/argon2', async (original) => {
	const echt = await original<typeof import('@node-rs/argon2')>();
	argon2.verify.mockImplementation(echt.verify);
	return { ...echt, verify: argon2.verify };
});

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const PASSWORT = 'ein-langes-Testpasswort-1';

describe.skipIf(!url)('Wartezeit bei der Anmeldung', () => {
	let db: typeof import('../db/index.ts').db;
	let adressSchluessel: typeof import('./fehlversuche.ts').adressSchluessel;
	let anmelden: typeof import('./local.ts').loginWithPassword;

	/** Antworten auf mehrere falsche Passwörter hintereinander */
	async function fehlversuche(adresse: string, anzahl = 7) {
		const antworten: string[] = [];
		for (let i = 0; i < anzahl; i++) {
			const r = await anmelden(adresse, `falsch-${i}`, '192.0.2.1');
			antworten.push(r.ok ? 'ok' : r.reason);
		}
		return antworten;
	}

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('../db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'wartezeit');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
		db = (await import('../db/index.ts')).db;
		const { runMigrations } = await import('../db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		({ loginWithPassword: anmelden } = await import('./local.ts'));
		({ adressSchluessel } = await import('./fehlversuche.ts'));
		const { hashPassword } = await import('./password.ts');
		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus A', 'HA', true)`
		);
		await db.execute(sql`
			insert into persons (id, tenant_id, email, display_name, auth_source, entra_oid) values
				('00000000-0000-0000-0000-0000000000a1', ${T}, 'lena@haus-a.test', 'Lena', 'local', null),
				('00000000-0000-0000-0000-0000000000a2', ${T}, 'max@haus-a.test', 'Max', 'entra', 'oid-max'),
				('00000000-0000-0000-0000-0000000000a3', ${T}, 'ina@haus-a.test', 'Ina', 'local', null),
				('00000000-0000-0000-0000-0000000000a4', ${T}, 'tom@haus-a.test', 'Tom', 'local', null),
				('00000000-0000-0000-0000-0000000000a5', ${T}, 'iris@haus-a.test', 'Iris', 'local', null)`);
		await db.execute(sql`
			insert into persons (id, tenant_id, email, display_name, auth_source, status, disabled_at, disabled_by) values
				('00000000-0000-0000-0000-0000000000a6', ${T}, 'gesa@haus-a.test', 'Gesa', 'local', 'disabled', now(), 'verwaltung'),
				('00000000-0000-0000-0000-0000000000a7', ${T}, 'ingo@haus-a.test', 'Ingo', 'local', 'invited', null, null)`);
		const hash = await hashPassword(PASSWORT);
		await db.execute(sql`
			insert into local_credentials (person_id, password_hash) values
				('00000000-0000-0000-0000-0000000000a1', ${hash}),
				('00000000-0000-0000-0000-0000000000a3', ${hash}),
				('00000000-0000-0000-0000-0000000000a4', ${hash}),
				('00000000-0000-0000-0000-0000000000a5', ${hash}),
				('00000000-0000-0000-0000-0000000000a6', ${hash}),
				('00000000-0000-0000-0000-0000000000a7', null)`);
	});

	it('gilt für jede Adresse gleich', async () => {
		const mitKonto = await fehlversuche('lena@haus-a.test');
		expect(mitKonto).toEqual([...Array(5).fill('invalid'), 'wait', 'wait']);
		expect(await fehlversuche('niemand@haus-a.test')).toEqual(mitKonto);
		expect(await fehlversuche('max@haus-a.test')).toEqual(mitKonto);
		expect(await fehlversuche('gesa@haus-a.test')).toEqual(mitKonto);
		expect(await fehlversuche('ingo@haus-a.test')).toEqual(mitKonto);
	});

	it('gesperrtes und eingeladenes Konto: auch das richtige Passwort wird abgelehnt', async () => {
		await db.execute(sql`delete from anmeldeversuche`);
		for (const adresse of ['gesa@haus-a.test', 'ingo@haus-a.test', 'max@haus-a.test'])
			expect(await anmelden(adresse, PASSWORT, '192.0.2.1')).toEqual({
				ok: false,
				reason: 'invalid'
			});
	});

	it('rechnet auch ohne Konto ein Passwort nach', async () => {
		argon2.verify.mockClear();
		for (const adresse of ['neu-1@haus-a.test', 'gesa@haus-a.test', 'iris@haus-a.test'])
			await anmelden(adresse, 'falsch', '192.0.2.1');
		expect(argon2.verify).toHaveBeenCalledTimes(3);
	});

	it('zählt eine Adresse unabhängig von der Schreibweise', async () => {
		await fehlversuche('Fremd@haus-a.test ', 5);
		expect(await fehlversuche('fremd@HAUS-A.test', 1)).toEqual(['wait']);
	});

	it('zählt mit und ohne Konto an derselben Stelle und speichert keine Adresse', async () => {
		const [{ konto }] = await db.execute<{ konto: number }>(
			sql`select sum(failed_attempts + geraet_fehlversuche)::int as konto from local_credentials`
		);
		expect(konto).toBe(0);
		const zeilen = await db.execute<{ schluessel: string; anzahl: number }>(
			sql`select schluessel, anzahl from anmeldeversuche`
		);
		for (const adresse of ['fremd'])
			expect(
				zeilen.find((z) => z.schluessel === adressSchluessel(`${adresse}@haus-a.test`))?.anzahl
			).toBe(5);
		expect(JSON.stringify(zeilen)).not.toMatch(/lena|haus-a/);
	});

	it('hält andere Konten nicht auf', async () => {
		expect(await anmelden('ina@haus-a.test', PASSWORT, '192.0.2.1')).toMatchObject({ ok: true });
	});

	it('gilt auch bei gleichzeitigen Anfragen, mit derselben Dauer', async () => {
		const gleichzeitig = async (adresse: string) => {
			const alle = await Promise.all(
				Array.from({ length: 12 }, (_, i) => anmelden(adresse, `falsch-${i}`, '192.0.2.1'))
			);
			const wartet = alle.filter((r) => !r.ok && r.reason === 'wait');
			return {
				geprueft: alle.length - wartet.length,
				sekunden: Math.max(...wartet.map((r) => ('seconds' in r ? r.seconds : 0)))
			};
		};
		expect(await gleichzeitig('tom@haus-a.test')).toEqual({ geprueft: 5, sekunden: 2 });
		expect(await gleichzeitig('unbekannt@haus-a.test')).toEqual({ geprueft: 5, sekunden: 2 });
	});

	it('behandelt Unicode-Schreibweisen überall gleich', async () => {
		await fehlversuche('\u0130ris@haus-a.test', 5);
		await fehlversuche('\u0130xyz@haus-a.test', 5);
		const mit = await fehlversuche('iris@haus-a.test', 1);
		expect(await fehlversuche('ixyz@haus-a.test', 1)).toEqual(mit);
	});

	it('richtiges Passwort zählt nicht und löscht frühere Fehlversuche nicht', async () => {
		const stand = async () =>
			(
				await db.execute<{ n: number; zuletzt: string | null }>(
					sql`select anzahl as n, zuletzt::text from anmeldeversuche
						where schluessel = ${adressSchluessel('ina@haus-a.test')}`
				)
			)[0];
		// Aus dem Test oben: richtiges Passwort ohne Fehlversuch
		expect(await stand()).toEqual({ n: 0, zuletzt: null });
		await fehlversuche('ina@haus-a.test', 2);
		const vorher = await stand();
		expect(vorher.n).toBe(2);
		expect(await anmelden('ina@haus-a.test', PASSWORT, '192.0.2.1')).toMatchObject({ ok: true });
		expect(await stand()).toEqual(vorher);
	});

	it('richtiges Passwort hebt die Wartezeit eines gleichzeitigen Fehlversuchs nicht auf', async () => {
		const { useRecoveryCode: codePruefen } = await import('./local.ts');
		const id = '00000000-0000-0000-0000-0000000000a3';
		// Passwort im Konto und Code zählen im selben Zähler
		const { checkCurrentPassword } = await import('./local.ts');
		const ohneWartezeit: number[] = [];
		let gepruefteRunden = 0;
		for (let i = 0; i < 60; i++) {
			await db.execute(sql`update local_credentials
				set failed_attempts = 2, last_failed_at = now() - interval '1 hour' where person_id = ${id}`);
			const [, code] = await Promise.all([
				checkCurrentPassword(id, PASSWORT, '192.0.2.1'),
				// Verzögert, damit der Code auch während der Passwortprüfung zählt
				new Promise((weiter) => setTimeout(weiter, i % 12)).then(() =>
					codePruefen(id, 'AAAA-BBBB-CCCC')
				)
			]);
			const [s] = await db.execute<{ alt: boolean }>(
				sql`select last_failed_at < now() - interval '1 minute' as alt from local_credentials where person_id = ${id}`
			);
			// Ein wegen der Wartezeit abgewiesener Code wurde nicht geprüft und zählt nicht
			const geprueft = !code.ok && code.warten === 0;
			if (geprueft) gepruefteRunden++;
			if (geprueft && s.alt) ohneWartezeit.push(i);
		}
		expect(gepruefteRunden).toBeGreaterThan(0);
		expect(ohneWartezeit).toEqual([]);
	});

	it('Aufräumen löscht nur Einträge, die nicht mehr zählen', async () => {
		const { alteVersucheLoeschen } = await import('./fehlversuche.ts');
		await db.execute(sql`delete from anmeldeversuche`);
		await db.execute(sql`insert into anmeldeversuche (schluessel, anzahl, zuletzt) values
			('alt', 9, now() - interval '25 hours'), ('frisch', 9, now() - interval '23 hours'), ('leer', 0, null)`);
		await alteVersucheLoeschen();
		const rest = await db.execute<{ schluessel: string }>(
			sql`select schluessel from anmeldeversuche`
		);
		expect(rest.map((r) => r.schluessel)).toEqual(['frisch']);
	});
});
