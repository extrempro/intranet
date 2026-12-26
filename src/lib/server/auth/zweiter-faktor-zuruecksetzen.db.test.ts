/**
 * Zweiten Faktor durch System-Admins zurücksetzen, mit echter Datenbank.
 * Läuft nur mit TEST_DATABASE_URL; eigene Datenbank <name>_faktorweg.
 */
import { sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cookies } from '@sveltejs/kit';
import type { Principal } from './access.ts';
import type { Pending } from './local.ts';

const mails: { to: string; subject: string; text: string }[] = [];
let mailBereit = true;
let mailFehler = false;
vi.mock('../mail.ts', () => ({
	mailConfigured: async () => mailBereit,
	escapeHtml: (s: string) => s,
	sendMail: async (m: { to: string; subject: string; text: string }) => {
		if (mailFehler) throw new Error('kein Mailserver');
		mails.push(m);
	}
}));

const url = process.env.TEST_DATABASE_URL;
const T1 = '00000000-0000-0000-0000-000000000001';
const T2 = '00000000-0000-0000-0000-000000000002';
const P = {
	admin: '00000000-0000-0000-0000-0000000000e1',
	lena: '00000000-0000-0000-0000-0000000000e2',
	entra: '00000000-0000-0000-0000-0000000000e3',
	mandantenAdmin: '00000000-0000-0000-0000-0000000000e4',
	andere: '00000000-0000-0000-0000-0000000000e5'
};
const PASSWORT = 'ein-langes-Testpasswort-1';
const IP = '192.0.2.1';
const ORIGIN = 'https://intranet.example.org';

describe.skipIf(!url)('Zweiten Faktor zurücksetzen', () => {
	let db: typeof import('../db/index.ts').db;
	let local: typeof import('./local.ts');
	let m: typeof import('./zweiter-faktor-zuruecksetzen.ts');
	let laden: (id: string) => Promise<Principal>;
	let hash: string;

	const zuruecksetzen = async (wer: string, wen: string) =>
		m.zweitenFaktorZuruecksetzen(await laden(wer), wen, ORIGIN, IP);

	async function rest(id: string) {
		const [r] = await db.execute<Record<string, number>>(sql`select
			(select count(*)::int from passkeys where person_id = ${id}) as passkeys,
			(select count(*)::int from recovery_codes where person_id = ${id}) as codes,
			(select count(*)::int from sessions where person_id = ${id}) as sitzungen,
			(select count(*)::int from pending_logins where person_id = ${id}) as halbfertig,
			(select count(*)::int from password_resets where person_id = ${id} and used_at is null) as links,
			(select count(*)::int from local_credentials where person_id = ${id} and totp_secret_enc is not null) as totp`);
		return r;
	}

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('../db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'faktorweg');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		db = (await import('../db/index.ts')).db;
		const { runMigrations } = await import('../db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		local = await import('./local.ts');
		m = await import('./zweiter-faktor-zuruecksetzen.ts');
		const { loadPrincipal } = await import('./access.ts');
		laden = (id) => loadPrincipal({ id, tenantId: T1 } as never);
		hash = await (await import('./password.ts')).hashPassword(PASSWORT);
		await db.execute(sql`insert into tenants (id, name, short_name, is_main) values
			(${T1}, 'Haus A', 'HA', true), (${T2}, 'Haus B', 'HB', false)`);
		await db.execute(sql`
			insert into persons (id, tenant_id, email, display_name, auth_source, entra_oid) values
				(${P.admin}, ${T1}, 'ada@haus-a.test', 'Ada', 'local', null),
				(${P.lena}, ${T1}, 'lena@haus-a.test', 'Lena', 'local', null),
				(${P.entra}, ${T1}, 'max@haus-a.test', 'Max', 'entra', 'oid-max'),
				(${P.mandantenAdmin}, ${T1}, 'mia@haus-a.test', 'Mia', 'local', null),
				(${P.andere}, ${T2}, 'bea@haus-b.test', 'Bea', 'local', null)`);
		await db.execute(sql`
			insert into role_assignments (person_id, role, scope, scope_tenant_id) values
				(${P.admin}, 'system_admin', 'all', null),
				(${P.mandantenAdmin}, 'mandanten_admin', 'tenant', ${T1})`);
	});

	beforeEach(async () => {
		mails.length = 0;
		mailBereit = true;
		mailFehler = false;
		await db.execute(sql`update persons set status = 'active', disabled_at = null`);
		for (const id of [P.admin, P.lena, P.andere, P.mandantenAdmin]) {
			await db.execute(sql`delete from passkeys where person_id = ${id}`);
			await db.execute(sql`delete from sessions where person_id = ${id}`);
			await db.execute(sql`delete from pending_logins where person_id = ${id}`);
			await db.execute(sql`delete from password_resets where person_id = ${id}`);
			await db.execute(sql`
				insert into local_credentials (person_id, password_hash, totp_secret_enc, totp_confirmed_at)
				values (${id}, ${hash}, 'geheim', now())
				on conflict (person_id) do update set password_hash = ${hash}, totp_secret_enc = 'geheim',
					totp_confirmed_at = now(), failed_attempts = 0, last_failed_at = null`);
			await db.execute(sql`insert into passkeys (id, person_id, public_key, counter, name)
				values (${'pk-' + id}, ${id}, ${Buffer.from('x')}, 0, 'Passkey')`);
			await db.execute(sql`insert into sessions (id, person_id, auth_method, expires_at)
				values (${'s-' + id}, ${id}, 'local', now() + interval '1 day')`);
			await db.execute(sql`insert into pending_logins (id, person_id, purpose, expires_at)
				values (${'p-' + id}, ${id}, 'mfa', now() + interval '10 minutes')`);
			await db.execute(sql`insert into password_resets (token_hash, person_id, expires_at)
				values (${'t-' + id}, ${id}, now() + interval '10 minutes')`);
			await local.replaceRecoveryCodes(id);
		}
	});

	it('entfernt alles und das alte Passwort genügt nicht mehr', async () => {
		const vorher = await rest(P.andere);
		expect(await zuruecksetzen(P.admin, P.lena)).toEqual({ name: 'Lena', mailVerschickt: true });
		expect(await rest(P.lena)).toEqual({
			passkeys: 0,
			codes: 0,
			sitzungen: 0,
			halbfertig: 0,
			links: 0,
			totp: 0
		});
		// Wer nur das bisherige Passwort kennt, darf keinen eigenen zweiten Faktor einrichten
		expect(await local.loginWithPassword('lena@haus-a.test', PASSWORT, IP)).toEqual({
			ok: false,
			reason: 'invalid'
		});
		expect(await rest(P.andere)).toEqual(vorher);
		expect(mails).toHaveLength(1);
		expect(mails[0].to).toBe('lena@haus-a.test');
		expect(mails[0].text).toContain(`${ORIGIN}/anmelden/passwort-vergessen`);
		const [a] = await db.execute<{ actor_id: string; entity_id: string }>(
			sql`select actor_id, entity_id from audit_log where action = 'person.second_factor_reset'`
		);
		expect(a).toEqual({ actor_id: P.admin, entity_id: P.lena });
	});

	it('danach: neues Passwort per E-Mail, dann zweiten Faktor neu einrichten', async () => {
		await zuruecksetzen(P.admin, P.lena);
		const reset = await import('./reset.ts');
		await reset.requestPasswordReset('lena@haus-a.test', ORIGIN, IP);
		const token = mails.at(-1)!.text.match(/passwort-neu\/([A-Za-z0-9_-]+)/)![1];
		expect(await reset.completeReset(token, P.lena, 'neues-Testpasswort-22', IP)).toBe(true);
		expect(
			await local.loginWithPassword('lena@haus-a.test', 'neues-Testpasswort-22', IP)
		).toMatchObject({ ok: true, needsSetup: true });
	});

	it('nur System-Admins, auch nicht in der Ansicht als …', async () => {
		const vorher = await rest(P.lena);
		for (const wer of [P.lena, P.mandantenAdmin, P.andere])
			await expect(zuruecksetzen(wer, P.lena)).rejects.toThrow('nur System-Admins');
		const ansicht = { ...(await laden(P.admin)), ansicht: true } as Principal;
		await expect(m.zweitenFaktorZuruecksetzen(ansicht, P.lena, ORIGIN, IP)).rejects.toThrow(
			'nur System-Admins'
		);
		expect(await m.zweiterFaktorStand(await laden(P.mandantenAdmin), P.lena)).toBeNull();
		expect(await rest(P.lena)).toEqual(vorher);
		expect(mails).toEqual([]);
	});

	it('nicht für sich selbst, Microsoft-Konten, gesperrte Konten und unbekannte Personen', async () => {
		await expect(zuruecksetzen(P.admin, P.admin)).rejects.toThrow('eigenen');
		await expect(zuruecksetzen(P.admin, P.entra)).rejects.toThrow('Microsoft');
		await expect(zuruecksetzen(P.admin, 'kaputt')).rejects.toThrow('nicht gefunden');
		await expect(zuruecksetzen(P.admin, T1)).rejects.toThrow('nicht gefunden');
		await db.execute(
			sql`update persons set status = 'disabled', disabled_at = now() where id = ${P.lena}`
		);
		await expect(zuruecksetzen(P.admin, P.lena)).rejects.toThrow('aktiven');
	});

	it('ohne E-Mail-Versand oder ohne zweiten Faktor passiert nichts', async () => {
		const vorher = await rest(P.lena);
		mailBereit = false;
		await expect(zuruecksetzen(P.admin, P.lena)).rejects.toThrow('E-Mail-Versand');
		expect(await rest(P.lena)).toEqual(vorher);
		mailBereit = true;
		await zuruecksetzen(P.admin, P.lena);
		await expect(zuruecksetzen(P.admin, P.lena)).rejects.toThrow('kein zweiter Faktor');
	});

	it('meldet, wenn die E-Mail nicht ankam', async () => {
		mailFehler = true;
		const r = await zuruecksetzen(P.admin, P.andere);
		expect(r).toEqual({ name: 'Bea', mailVerschickt: false });
		expect(m.zurueckgesetztText(r)).toContain('nicht gesendet');
		const zeilen = await db.execute(
			sql`select 1 from audit_log where action = 'person.second_factor_mail_failed'`
		);
		expect(zeilen).toHaveLength(1);
	});

	it('neuer Link sofort möglich, auch nach drei Anfragen in der Stunde', async () => {
		const reset = await import('./reset.ts');
		for (let i = 0; i < 3; i++) await reset.requestPasswordReset('lena@haus-a.test', ORIGIN, IP);
		await zuruecksetzen(P.admin, P.lena);
		mails.length = 0;
		await reset.requestPasswordReset('lena@haus-a.test', ORIGIN, IP);
		expect(mails).toHaveLength(1);
	});

	describe('Anfragen, die das Zurücksetzen überholen wollen', () => {
		const cookies = { set() {}, delete() {}, get: () => undefined } as unknown as Cookies;
		const meta = { userAgent: null, ip: IP };

		it('geprüftes altes Passwort beginnt keine Anmeldung mehr', async () => {
			const r = await local.loginWithPassword('lena@haus-a.test', PASSWORT, IP);
			if (!r.ok) throw new Error('Anmeldung erwartet');
			await zuruecksetzen(P.admin, P.lena);
			for (const zweck of ['setup', 'mfa'] as const)
				expect(await local.startPending(cookies, P.lena, zweck, '/', r.hash)).toBe(false);
			expect((await rest(P.lena)).halbfertig).toBe(0);
		});

		it('offene Einrichtung und offene Anmeldung schreiben nichts mehr', async () => {
			const { completeLocalLogin, completePasskeyLogin } = await import('./complete.ts');
			const { anmeldungBesteht } = await import('./konto-sperre.ts');
			const { generateHOTP } = await import('@oslojs/otp');
			const { generateTotpKey } = await import('./totp.ts');
			process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
			const key = generateTotpKey();
			const pending = {
				id: 'p-' + P.lena,
				personId: P.lena,
				ziel: '/',
				pendingTotpEnc: local.encryptTotpKey(key)
			} as Pending;
			await zuruecksetzen(P.admin, P.lena);
			const code = generateHOTP(key, BigInt(Math.floor(Date.now() / 30_000)), 6);
			expect(await local.confirmTotpSetup(pending, code)).toBe(false);
			// Dieselbe Prüfung schützt das Speichern eines neuen Passkeys
			expect(await db.transaction((tx) => anmeldungBesteht(tx, pending))).toBe(false);
			expect(await completeLocalLogin(cookies, pending, { ...meta, method: 'totp' })).toBeNull();
			expect(await completePasskeyLogin(cookies, P.lena, 'pk-' + P.lena, meta)).toBe(false);
			expect(await rest(P.lena)).toMatchObject({ totp: 0, passkeys: 0, sitzungen: 0 });
		});

		it('eine halbfertige Anmeldung lässt sich nur einmal abschließen', async () => {
			const { completeLocalLogin } = await import('./complete.ts');
			const pending = { id: 'p-' + P.lena, personId: P.lena, ziel: '/' } as Pending;
			const alle = await Promise.all(
				Array.from({ length: 4 }, () =>
					completeLocalLogin(cookies, pending, { ...meta, method: 'totp' })
				)
			);
			expect(alle.filter((z) => z !== null)).toEqual(['/']);
		});

		it('nach dem Abschluss bleibt keine andere Einrichtung offen', async () => {
			const { completeLocalLogin } = await import('./complete.ts');
			await db.execute(sql`insert into pending_logins (id, person_id, purpose, expires_at) values
				('ein-1', ${P.lena}, 'setup', now() + interval '10 minutes'),
				('ein-2', ${P.lena}, 'setup', now() + interval '10 minutes')`);
			const pending = { id: 'ein-1', personId: P.lena, ziel: '/' } as Pending;
			expect(await completeLocalLogin(cookies, pending, { ...meta, method: 'setup' })).toBe('/');
			// Übrig ist nur die Anmeldung an einem anderen Gerät
			const offen = await db.execute<{ id: string }>(
				sql`select id from pending_logins where person_id = ${P.lena}`
			);
			expect(offen.map((o) => o.id)).toEqual(['p-' + P.lena]);
		});

		it('„Passwort ändern“ beendet halbfertige Anmeldungen', async () => {
			vi.stubGlobal('fetch', async () => new Response(''));
			const NEU = 'eigenes-Testpasswort-44';
			const r = await local.changePassword({
				personId: P.lena,
				current: PASSWORT,
				next: NEU,
				repeat: NEU,
				ip: IP,
				keepSessionId: 's-' + P.lena
			});
			vi.unstubAllGlobals();
			expect(r).toMatchObject({ ok: true });
			expect(await rest(P.lena)).toMatchObject({ halbfertig: 0, sitzungen: 1 });
		});

		it('„Passwort ändern“ gleichzeitig: danach gilt nie das Passwort aus der alten Sitzung', async () => {
			vi.stubGlobal('fetch', async () => new Response(''));
			const NEU = 'fremdes-Testpasswort-33';
			for (let i = 0; i < 12; i++) {
				await db.execute(sql`update local_credentials set password_hash = ${hash},
					totp_secret_enc = 'geheim', totp_confirmed_at = now() where person_id = ${P.lena}`);
				await Promise.all([
					local.changePassword({
						personId: P.lena,
						current: PASSWORT,
						next: NEU,
						repeat: NEU,
						ip: IP,
						keepSessionId: 'x'
					}),
					new Promise((f) => setTimeout(f, i * 8)).then(() => zuruecksetzen(P.admin, P.lena))
				]);
				expect(await local.loginWithPassword('lena@haus-a.test', NEU, IP)).toMatchObject({
					ok: false
				});
				await db.execute(
					sql`update local_credentials set failed_attempts = 0, last_failed_at = null`
				);
			}
			vi.unstubAllGlobals();
		});

		it('neues Passwort per Link gleichzeitig: keine Verklemmung', async () => {
			const reset = await import('./reset.ts');
			const { sha256Hex } = await import('../crypto.ts');
			for (let i = 0; i < 12; i++) {
				const token = 'z'.repeat(40) + i;
				await db.execute(sql`update local_credentials set password_hash = ${hash},
					totp_secret_enc = 'geheim', totp_confirmed_at = now() where person_id = ${P.lena}`);
				await db.execute(sql`insert into password_resets (token_hash, person_id, expires_at)
					values (${sha256Hex(token)}, ${P.lena}, now() + interval '10 minutes')`);
				await Promise.all([
					reset.completeReset(token, P.lena, 'neues-Testpasswort-22', IP),
					new Promise((f) => setTimeout(f, i * 2)).then(() => zuruecksetzen(P.admin, P.lena))
				]);
			}
		});
	});
});
