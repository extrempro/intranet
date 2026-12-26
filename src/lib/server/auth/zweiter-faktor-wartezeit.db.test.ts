/**
 * Wartezeit beim zweiten Faktor und beim aktuellen Passwort, auch bei gleichzeitigen
 * Anfragen. Läuft nur mit TEST_DATABASE_URL; eigene Datenbank <name>_zweiterfaktor.
 */
import { generateHOTP } from '@oslojs/otp';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateTotpKey, verifyTotpStep } from './totp.ts';

vi.mock('../mail.ts', () => ({
	mailConfigured: async () => true,
	escapeHtml: (s: string) => s,
	sendMail: async () => {}
}));

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const ID = '00000000-0000-0000-0000-0000000000b1';
const PASSWORT = 'ein-langes-Testpasswort-1';
const NEUES_PASSWORT = 'ein-anderes-Testpasswort-2';
const GEHEIMNIS = generateTotpKey();

describe.skipIf(!url)('Wartezeit beim zweiten Faktor', () => {
	let db: typeof import('../db/index.ts').db;
	let local: typeof import('./local.ts');
	let b: typeof import('./bestaetigung.ts');

	const richtigerCode = () => generateHOTP(GEHEIMNIS, BigInt(Math.floor(Date.now() / 30_000)), 6);
	const falscherCode = () => {
		let n = 0;
		const code = () => String(n).padStart(6, '0');
		while (verifyTotpStep(GEHEIMNIS, code(), null) !== null) n++;
		return code();
	};

	async function stand() {
		const [s] = await db.execute<{ n: number; zuletzt: string | null }>(
			sql`select failed_attempts as n, last_failed_at::text as zuletzt from local_credentials where person_id = ${ID}`
		);
		return s;
	}

	/** Schickt 12 Versuche gleichzeitig; true = geprüft, false = wegen Wartezeit abgewiesen */
	async function gleichzeitig(versuch: () => Promise<boolean>) {
		const alle = await Promise.all(Array.from({ length: 12 }, versuch));
		return alle.filter(Boolean).length;
	}

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('../db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'zweiterfaktor');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
		db = (await import('../db/index.ts')).db;
		const { runMigrations } = await import('../db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		// Kein Abgleich bekannter Passwörter über das Netz
		vi.stubGlobal('fetch', async () => new Response(''));
		local = await import('./local.ts');
		b = await import('./bestaetigung.ts');
		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus A', 'HA', true)`
		);
		await db.execute(sql`insert into persons (id, tenant_id, email, display_name, auth_source)
			values (${ID}, ${T}, 'lena@haus-a.test', 'Lena', 'local')`);
		const { hashPassword } = await import('./password.ts');
		const { encryptSecret } = await import('../crypto.ts');
		await db.execute(sql`insert into local_credentials (person_id, password_hash, totp_secret_enc, totp_confirmed_at)
			values (${ID}, ${await hashPassword(PASSWORT)}, ${encryptSecret(GEHEIMNIS)}, now())`);
	});

	afterAll(() => vi.unstubAllGlobals());

	beforeEach(async () => {
		await db.execute(sql`update local_credentials
			set failed_attempts = 0, last_failed_at = null, totp_last_step = null where person_id = ${ID}`);
	});

	it('Code aus der App: höchstens 5 von 12 gleichzeitigen Versuchen werden geprüft', async () => {
		const geprueft = await gleichzeitig(async () => {
			const r = await local.verifyTotpForPerson(ID, falscherCode());
			return r.ok || r.warten === 0;
		});
		expect(geprueft).toBe(5);
		// Während der Wartezeit hilft auch der richtige Code nicht
		expect(await local.verifyTotpForPerson(ID, richtigerCode())).toMatchObject({ ok: false });
		expect((await stand()).n).toBe(5);
	});

	it('Wiederherstellungscode: höchstens 5 von 12, der richtige bleibt danach unbenutzt', async () => {
		const [code] = await local.replaceRecoveryCodes(ID);
		const geprueft = await gleichzeitig(async () => {
			const r = await local.useRecoveryCode(ID, 'AAAA-BBBB-CCCC');
			return r.ok || r.warten === 0;
		});
		expect(geprueft).toBe(5);
		expect(await local.useRecoveryCode(ID, code)).toMatchObject({ ok: false });
		expect(await local.remainingRecoveryCodes(ID)).toBe(10);
	});

	it('Bestätigung in der Sitzung: höchstens 5 von 12', async () => {
		const locals = {
			person: { id: ID },
			session: { id: 'sitzung', authMethod: 'local' },
			teams: false
		} as unknown as App.Locals;
		const geprueft = await gleichzeitig(async () => {
			const r = await b.mitCodeBestaetigen(locals, 'AAAA-BBBB-CCCC', '192.0.2.1');
			return r.ok || r.grund !== 'warten';
		});
		expect(geprueft).toBe(5);
	});

	it('aktuelles Passwort: höchstens 5 von 12', async () => {
		const geprueft = await gleichzeitig(async () => {
			const r = await local.checkCurrentPassword(ID, 'falsch', '192.0.2.1');
			return r.ok || r.reason !== 'wait';
		});
		expect(geprueft).toBe(5);
	});

	it('richtige Eingaben: Code setzt zurück, Passwort lässt frühere Fehlversuche stehen', async () => {
		await local.verifyTotpForPerson(ID, falscherCode());
		const vorher = await stand();
		expect(vorher.n).toBe(1);
		expect(await local.checkCurrentPassword(ID, PASSWORT, '192.0.2.1')).toMatchObject({ ok: true });
		expect(await stand()).toEqual(vorher);
		expect(await local.verifyTotpForPerson(ID, richtigerCode())).toEqual({ ok: true });
		expect(await stand()).toEqual({ n: 0, zuletzt: null });
	});

	it('Passwort ändern lässt Fehlversuche beim zweiten Faktor stehen', async () => {
		for (let i = 0; i < 4; i++) await local.verifyTotpForPerson(ID, falscherCode());
		const vorher = await stand();
		const r = await local.changePassword({
			personId: ID,
			current: PASSWORT,
			next: NEUES_PASSWORT,
			repeat: NEUES_PASSWORT,
			ip: '192.0.2.1',
			keepSessionId: 'sitzung'
		});
		expect(r).toMatchObject({ ok: true });
		expect(await stand()).toEqual(vorher);
	});

	it('nennt die Wartezeit auch ohne eingerichtete App', async () => {
		await db.execute(sql`update local_credentials
			set totp_confirmed_at = null, failed_attempts = 8, last_failed_at = now() where person_id = ${ID}`);
		const r = await local.verifyTotpForPerson(ID, '000000');
		await db.execute(
			sql`update local_credentials set totp_confirmed_at = now() where person_id = ${ID}`
		);
		expect(r.ok ? 0 : r.warten).toBeGreaterThan(0);
	});

	it('derselbe Code gilt auch gleichzeitig nur einmal', async () => {
		const code = richtigerCode();
		const alle = await Promise.all(
			Array.from({ length: 4 }, () => local.verifyTotpForPerson(ID, code))
		);
		expect(alle.filter((r) => r.ok)).toHaveLength(1);
	});
});
