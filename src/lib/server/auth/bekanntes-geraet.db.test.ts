/**
 * Fremde Fehlversuche halten die Person nicht auf: getrennte Zähler, bekannte Geräte,
 * Passkeys ohne Wartezeit. Läuft nur mit TEST_DATABASE_URL; eigene Datenbank <name>_geraet.
 */
import type { Cookies } from '@sveltejs/kit';
import { generateHOTP } from '@oslojs/otp';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateTotpKey } from './totp.ts';

vi.mock('../mail.ts', () => ({
	mailConfigured: async () => true,
	escapeHtml: (s: string) => s,
	sendMail: async () => {}
}));

// Nur die Wartezeit wird geprüft, nicht die Signatur des Passkeys
vi.mock('@simplewebauthn/server', () => ({
	verifyAuthenticationResponse: async () => ({
		verified: true,
		authenticationInfo: { newCounter: 1 }
	})
}));

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const LENA = '00000000-0000-0000-0000-0000000000c1';
const TOM = '00000000-0000-0000-0000-0000000000c2';
const ADRESSE = 'lena@haus-a.test';
const PASSWORT = 'ein-langes-Testpasswort-1';
const IP = '192.0.2.1';
const GEHEIMNIS = generateTotpKey();

const LEER = { person: 0, geraet: 0, adresse: 0 };

/** Ein Browser mit eigenen Cookies */
function browser() {
	const werte = new Map<string, string>();
	return {
		werte,
		cookies: {
			get: (n: string) => werte.get(n),
			set: (n: string, w: string) => void werte.set(n, w),
			delete: (n: string) => void werte.delete(n)
		} as unknown as Cookies
	};
}

describe.skipIf(!url)('Bekannte Geräte', () => {
	let db: typeof import('../db/index.ts').db;
	let local: typeof import('./local.ts');
	let geraet: typeof import('./geraet.ts');
	let adressSchluessel: typeof import('./fehlversuche.ts').adressSchluessel;
	let hash: string;

	/** person: zweiter Faktor und Konto · geraet: bekanntes Gerät · adresse: unbekanntes Gerät */
	async function stand() {
		const [s] = await db.execute<{ person: number; geraet: number; adresse: number }>(
			sql`select failed_attempts as person, geraet_fehlversuche as geraet, coalesce((select anzahl
				from anmeldeversuche where schluessel = ${adressSchluessel(ADRESSE)}), 0) as adresse
				from local_credentials where person_id = ${LENA}`
		);
		return s;
	}

	/** Lange Wartezeit in allen drei Zählern */
	async function wartezeit() {
		await db.execute(sql`update local_credentials set failed_attempts = 9, last_failed_at = now(),
			geraet_fehlversuche = 9, geraet_fehlversuch_am = now() where person_id = ${LENA}`);
		await db.execute(sql`insert into anmeldeversuche (schluessel, anzahl, zuletzt)
			values (${adressSchluessel(ADRESSE)}, 9, now())`);
	}

	async function falsch(anzahl: number, cookies?: Cookies) {
		const antworten: string[] = [];
		for (let i = 0; i < anzahl; i++) {
			const r = await local.loginWithPassword(ADRESSE, `falsch-${i}`, IP, cookies);
			antworten.push(r.ok ? 'ok' : r.reason);
		}
		return antworten;
	}

	async function bekannterBrowser(id = LENA) {
		const b = browser();
		await geraet.geraetMerken(b.cookies, id);
		return b;
	}

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('../db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'geraet');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
		db = (await import('../db/index.ts')).db;
		const { runMigrations } = await import('../db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		vi.stubGlobal('fetch', async () => new Response(''));
		local = await import('./local.ts');
		geraet = await import('./geraet.ts');
		({ adressSchluessel } = await import('./fehlversuche.ts'));
		const { hashPassword } = await import('./password.ts');
		const { encryptSecret } = await import('../crypto.ts');
		hash = await hashPassword(PASSWORT);
		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus A', 'HA', true)`
		);
		await db.execute(sql`insert into persons (id, tenant_id, email, display_name, auth_source) values
			(${LENA}, ${T}, ${ADRESSE}, 'Lena', 'local'), (${TOM}, ${T}, 'tom@haus-a.test', 'Tom', 'local')`);
		await db.execute(sql`insert into local_credentials (person_id, password_hash, totp_secret_enc, totp_confirmed_at)
			values (${LENA}, ${hash}, ${encryptSecret(GEHEIMNIS)}, now()), (${TOM}, ${hash}, null, null)`);
	});

	afterAll(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	beforeEach(async () => {
		vi.useRealTimers();
		await db.execute(sql`update local_credentials set password_hash = ${hash}, failed_attempts = 0,
			last_failed_at = null, geraet_fehlversuche = 0, geraet_fehlversuch_am = null, totp_last_step = null`);
		await db.execute(sql`delete from anmeldeversuche`);
	});

	it('fremde Fehlversuche halten ein bekanntes Gerät nicht auf', async () => {
		const b = await bekannterBrowser();
		expect(await falsch(7)).toEqual([...Array(5).fill('invalid'), 'wait', 'wait']);
		expect(await stand()).toEqual({ person: 0, geraet: 0, adresse: 5 });
		// Unbekanntes Gerät: auch das richtige Passwort wartet
		expect(await local.loginWithPassword(ADRESSE, PASSWORT, IP)).toMatchObject({ reason: 'wait' });
		expect(await local.loginWithPassword(ADRESSE, PASSWORT, IP, browser().cookies)).toMatchObject({
			reason: 'wait'
		});
		// Bekanntes Gerät und zweiter Faktor gehen
		expect(await local.loginWithPassword(ADRESSE, PASSWORT, IP, b.cookies)).toMatchObject({
			ok: true
		});
		const code = generateHOTP(GEHEIMNIS, BigInt(Math.floor(Date.now() / 30_000)), 6);
		expect(await local.verifyTotpForPerson(LENA, code)).toEqual({ ok: true });
		expect(await stand()).toEqual({ ...LEER, adresse: 5 });
	});

	it('Raten bleibt auch an einem bekannten Gerät begrenzt', async () => {
		const b = await bekannterBrowser();
		expect(await falsch(7, b.cookies)).toEqual([...Array(5).fill('invalid'), 'wait', 'wait']);
		expect(await stand()).toEqual({ person: 0, geraet: 5, adresse: 0 });
		// Ein zweites bekanntes Gerät bekommt keine zusätzlichen Versuche
		expect(await falsch(1, (await bekannterBrowser()).cookies)).toEqual(['wait']);
	});

	it('ein mitgenommenes Merkmal sperrt weder zweiten Faktor noch Konto', async () => {
		const b = await bekannterBrowser();
		await falsch(6, b.cookies);
		expect(await local.checkCurrentPassword(LENA, PASSWORT, IP)).toMatchObject({ ok: true });
		const code = generateHOTP(GEHEIMNIS, BigInt(Math.floor(Date.now() / 30_000)), 6);
		expect(await local.verifyTotpForPerson(LENA, code)).toEqual({ ok: true });
		expect(await stand()).toEqual(LEER);
	});

	it('falsche Codes halten die Anmeldung am bekannten Gerät nicht auf', async () => {
		const b = await bekannterBrowser();
		for (let i = 0; i < 6; i++) await local.useRecoveryCode(LENA, 'AAAA-BBBB-CCCC');
		expect(await stand()).toEqual({ person: 5, geraet: 0, adresse: 0 });
		expect(await local.loginWithPassword(ADRESSE, PASSWORT, IP, b.cookies)).toMatchObject({
			ok: true
		});
		expect(await local.verifyTotpForPerson(LENA, '000000')).toMatchObject({ ok: false, warten: 2 });
	});

	it('der Zähler der Adresse endet nur mit einer Anmeldung an einem unbekannten Gerät', async () => {
		const { completeLocalLogin } = await import('./complete.ts');
		const { pendingLogins } = await import('../db/schema.ts');
		await db.delete(pendingLogins);
		const meta = { userAgent: null, ip: IP, method: 'totp' as const };
		async function anmeldung(b: ReturnType<typeof browser>) {
			await local.startPending(b.cookies, LENA, 'mfa', '/');
			const [pending] = await db.select().from(pendingLogins);
			expect(await completeLocalLogin(b.cookies, pending, meta)).toBe('/');
		}
		await wartezeit();
		await anmeldung(await bekannterBrowser());
		expect(await stand()).toMatchObject({ adresse: 9 });
		await anmeldung(browser());
		expect(await stand()).toMatchObject({ adresse: 0 });
	});

	it('das Merkmal gilt nur für diese Person, unverändert, mit aktuellem Passwort und 180 Tage', async () => {
		const b = await bekannterBrowser();
		const wert = b.werte.get(geraet.GERAET_COOKIE) as string;
		expect(geraet.geraetBekannt(b.cookies, LENA, hash)).toBe(true);
		expect(geraet.geraetBekannt(b.cookies, TOM, hash)).toBe(false);
		expect(geraet.geraetBekannt(b.cookies, LENA, 'anderer-hash')).toBe(false);
		expect(wert).not.toContain(LENA);
		const [zeit, signatur] = wert.split('.');
		for (const w of [
			'',
			'~',
			`${zeit}.`,
			`${Number(zeit) - 1}.${signatur}`,
			`0${wert}`,
			`${wert}x`,
			wert.repeat(200),
			`${wert.slice(0, -1)}ü`,
			`${wert}~`.replace(signatur, `${signatur}A`),
			wert.slice(0, -1),
			`x~x~x~x~x~${wert}`
		]) {
			b.werte.set(geraet.GERAET_COOKIE, w);
			expect(geraet.geraetBekannt(b.cookies, LENA, hash), w).toBe(false);
		}
		b.werte.set(geraet.GERAET_COOKIE, wert);
		vi.useFakeTimers({ now: Date.now() + 181 * 24 * 60 * 60 * 1000, toFake: ['Date'] });
		expect(geraet.geraetBekannt(b.cookies, LENA, hash)).toBe(false);
	});

	it('gemeinsames Gerät: mehrere Konten, je Person ein Eintrag', async () => {
		const b = await bekannterBrowser();
		await geraet.geraetMerken(b.cookies, TOM);
		await geraet.geraetMerken(b.cookies, LENA);
		expect(b.werte.get(geraet.GERAET_COOKIE)?.split('~')).toHaveLength(2);
		expect(geraet.geraetBekannt(b.cookies, LENA, hash)).toBe(true);
		expect(geraet.geraetBekannt(b.cookies, TOM, hash)).toBe(true);
	});

	it('übernimmt keine kaputten Einträge und verträgt einen fehlenden Schlüssel', async () => {
		const b = browser();
		b.werte.set(geraet.GERAET_COOKIE, `1.${'x'.repeat(5000)}~kaputt`);
		await geraet.geraetMerken(b.cookies, LENA);
		const wert = b.werte.get(geraet.GERAET_COOKIE) as string;
		expect(wert.split('~')).toHaveLength(1);
		const fehler = vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.stubEnv('ENCRYPTION_KEY', '');
		expect(geraet.geraetBekannt(b.cookies, LENA, hash)).toBe(false);
		await geraet.geraetMerken(b.cookies, LENA);
		expect(b.werte.get(geraet.GERAET_COOKIE)).toBe(wert);
		expect(fehler).toHaveBeenCalledTimes(2);
		vi.unstubAllEnvs();
		fehler.mockRestore();
	});

	it('nach einem Tag Ruhe beginnt die Zählung neu, mit und ohne Konto gleich', async () => {
		const unbekannt = async () => {
			const r = await local.loginWithPassword('niemand@haus-a.test', 'falsch', IP);
			return r.ok ? 'ok' : r.reason;
		};
		await falsch(6);
		for (let i = 0; i < 6; i++) await unbekannt();
		vi.useFakeTimers({ now: Date.now() + 24 * 60 * 60 * 1000, toFake: ['Date'] });
		const erwartet = [...Array(5).fill('invalid'), 'wait'];
		expect(await falsch(6)).toEqual(erwartet);
		const ohne: string[] = [];
		for (let i = 0; i < 6; i++) ohne.push(await unbekannt());
		expect(ohne).toEqual(erwartet);
	});

	it('ein Passkey geht trotz Wartezeit', async () => {
		await db.execute(sql`insert into passkeys (id, person_id, public_key, name)
			values ('pk-lena', ${LENA}, '\\x00', 'Schlüssel') on conflict do nothing`);
		const { verifyDirect } = await import('./passkey.ts');
		await wartezeit();
		const antwort = { id: 'pk-lena' } as Parameters<typeof verifyDirect>[0];
		expect(await verifyDirect(antwort, 'challenge', 'https://example.com')).toMatchObject({
			ok: true,
			personId: LENA
		});
		expect(await stand()).toEqual({ ...LEER, adresse: 9 });
	});

	it('Passwort über das Postfach: Danach sind alle Zähler leer', async () => {
		await wartezeit();
		const { sha256Hex } = await import('../crypto.ts');
		await db.execute(sql`insert into password_resets (token_hash, person_id, expires_at)
			values (${sha256Hex('link')}, ${LENA}, now() + interval '10 minutes')`);
		const { completeReset } = await import('./reset.ts');
		expect(await completeReset('link', LENA, 'ein-neues-Testpasswort-9', IP)).toBe(true);
		expect(await stand()).toEqual(LEER);
	});
});
