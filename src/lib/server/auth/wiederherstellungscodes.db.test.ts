/**
 * Neue Wiederherstellungscodes im Konto: nur mit Passwort und bestätigter Anmeldung,
 * danach E-Mail an die Person. Läuft nur mit TEST_DATABASE_URL; eigene Datenbank <name>_codes.
 */
import { sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mails: { to: string; subject: string; text: string }[] = [];
let versand: () => Promise<void> = async () => {};
vi.mock('../mail.ts', () => ({
	mailConfigured: async () => true,
	escapeHtml: (s: string) => s,
	sendMail: async (m: { to: string; subject: string; text: string }) => {
		mails.push(m);
		await versand();
	}
}));

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const ID = '00000000-0000-0000-0000-0000000000c1';
const PASSWORT = 'ein-langes-Testpasswort-1';

describe.skipIf(!url)('Neue Wiederherstellungscodes', () => {
	let db: typeof import('../db/index.ts').db;
	let local: typeof import('./local.ts');
	let neueCodes: (event: never) => unknown;
	let alterCode: string;

	/** Ruft die Formular-Aktion der Sicherheitsseite auf */
	function erzeugen(
		passwort: string,
		confirmedAt: Date | null,
		authMethod: 'local' | 'entra' = 'local'
	) {
		const body = new FormData();
		body.set('passwort', passwort);
		const event = {
			request: new Request('http://localhost/konto/sicherheit', { method: 'POST', body }),
			locals: {
				person: { id: ID, tenantId: T, email: 'lena@haus-a.test', displayName: 'Lena' },
				session: { id: 'sitzung', authMethod, confirmedAt },
				teams: false
			},
			getClientAddress: () => '192.0.2.1'
		};
		return Promise.resolve(neueCodes(event as never));
	}

	async function anzahlProtokoll() {
		const [r] = await db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'recovery_codes.regenerated'`
		);
		return r.n;
	}

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('../db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'codes');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		db = (await import('../db/index.ts')).db;
		const { runMigrations } = await import('../db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		local = await import('./local.ts');
		const seite = await import('../../../routes/(app)/konto/sicherheit/+page.server.ts');
		neueCodes = seite.actions.neueCodes as never;
		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus A', 'HA', true)`
		);
		await db.execute(sql`insert into persons (id, tenant_id, email, display_name, auth_source)
			values (${ID}, ${T}, 'lena@haus-a.test', 'Lena', 'local')`);
		const { hashPassword } = await import('./password.ts');
		await db.execute(sql`insert into local_credentials (person_id, password_hash)
			values (${ID}, ${await hashPassword(PASSWORT)})`);
	});

	beforeEach(async () => {
		mails.length = 0;
		versand = async () => {};
		await db.execute(sql`update local_credentials set failed_attempts = 0, last_failed_at = null`);
		[alterCode] = await local.replaceRecoveryCodes(ID);
	});

	it('Passwort allein genügt nicht: alte Codes bleiben, keine E-Mail', async () => {
		const vorher = await anzahlProtokoll();
		const abgelaufen = new Date(Date.now() - 11 * 60_000);
		for (const am of [null, abgelaufen]) {
			const r = await erzeugen(PASSWORT, am);
			expect(r).toMatchObject({ status: 403, data: { bestaetigung: true } });
			expect(r).not.toHaveProperty('data.codes');
		}
		expect(mails).toEqual([]);
		expect(await anzahlProtokoll()).toBe(vorher);
		expect(await local.useRecoveryCode(ID, alterCode)).toEqual({ ok: true });
	});

	it('Bestätigung allein genügt nicht: falsches Passwort wird abgelehnt', async () => {
		expect(await erzeugen('falsch', new Date())).toMatchObject({ status: 400 });
		expect(mails).toEqual([]);
		expect(await local.useRecoveryCode(ID, alterCode)).toEqual({ ok: true });
	});

	it('mit beidem: neue Codes gelten, alte nicht mehr, E-Mail und Protokoll', async () => {
		const vorher = await anzahlProtokoll();
		const r = (await erzeugen(PASSWORT, new Date())) as { codes: string[] };
		expect(r.codes).toHaveLength(10);
		expect(mails).toHaveLength(1);
		expect(mails[0].to).toBe('lena@haus-a.test');
		// Die Codes selbst stehen nie in der E-Mail
		for (const code of r.codes) expect(mails[0].text).not.toContain(code);
		expect(await anzahlProtokoll()).toBe(vorher + 1);
		expect(await local.useRecoveryCode(ID, alterCode)).toMatchObject({ ok: false });
		expect(await local.useRecoveryCode(ID, r.codes[0])).toEqual({ ok: true });
	});

	it('gleichzeitige Anfragen ergeben genau 10 gültige Codes', async () => {
		await Promise.all(Array.from({ length: 5 }, () => erzeugen(PASSWORT, new Date())));
		expect(await local.remainingRecoveryCodes(ID)).toBe(10);
	});

	it('wartet nicht auf den Mailserver und protokolliert einen Fehlversand', async () => {
		let abbrechen = () => {};
		versand = () => new Promise((_, ab) => (abbrechen = () => ab(new Error('kein Mailserver'))));
		const r = (await erzeugen(PASSWORT, new Date())) as { codes: string[] };
		expect(r.codes).toHaveLength(10);
		abbrechen();
		await vi.waitFor(async () => {
			const [z] = await db.execute<{ n: number }>(
				sql`select count(*)::int as n from audit_log where action = 'recovery_codes.mail_failed'`
			);
			expect(z.n).toBe(1);
		});
	});

	it('Microsoft-Konten haben keine Wiederherstellungscodes', async () => {
		await expect(erzeugen(PASSWORT, new Date(), 'entra')).rejects.toMatchObject({ status: 403 });
	});
});
