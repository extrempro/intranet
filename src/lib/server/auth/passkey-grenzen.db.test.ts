/**
 * Passkey als zweiter Faktor und zum Bestätigen: Anfragen sind begrenzt, eine Challenge gilt
 * einmal, Fehlversuche stehen im Protokoll. Läuft nur mit TEST_DATABASE_URL; eigene Datenbank <name>_passkeygrenzen.
 */
import type { Cookies } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Jede Antwort wird abgelehnt; die Signatur selbst prüft die Bibliothek
vi.mock('@simplewebauthn/server', () => ({
	generateAuthenticationOptions: async () => ({ challenge: `c-${Math.random()}` }),
	verifyAuthenticationResponse: async () => ({ verified: false })
}));

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const LENA = '00000000-0000-0000-0000-0000000000c1';
const ANTWORT = { id: 'pk-lena' };

describe.skipIf(!url)('Grenzen für Passkeys', () => {
	let db: typeof import('../db/index.ts').db;
	let local: typeof import('./local.ts');
	let anmelden: typeof import('../../../routes/(auth)/anmelden/passkey/+server.ts').POST;
	let bestaetigen: typeof import('../../../routes/(app)/bestaetigen/passkey/+server.ts').POST;
	const werte = new Map<string, string>();
	const cookies = {
		get: (n: string) => werte.get(n),
		set: (n: string, w: string) => void werte.set(n, w),
		delete: (n: string) => void werte.delete(n)
	} as unknown as Cookies;

	function ereignis(body: object, ip: string) {
		const ziel = new URL('https://intranet.example.com/');
		return {
			request: new Request(ziel, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(body)
			}),
			cookies,
			url: ziel,
			getClientAddress: () => ip,
			locals: {
				person: { id: LENA },
				session: { id: 'sitzung', authMethod: 'local' },
				principal: { personId: LENA },
				teams: false
			}
		} as unknown as Parameters<typeof anmelden>[0] & Parameters<typeof bestaetigen>[0];
	}

	async function protokoll(action: string) {
		const [{ n }] = await db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = ${action} and details->>'art' = 'passkey'`
		);
		return n;
	}

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('../db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'passkeygrenzen');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		db = (await import('../db/index.ts')).db;
		const { runMigrations } = await import('../db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		local = await import('./local.ts');
		({ POST: anmelden } = await import('../../../routes/(auth)/anmelden/passkey/+server.ts'));
		({ POST: bestaetigen } = await import('../../../routes/(app)/bestaetigen/passkey/+server.ts'));
		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus A', 'HA', true)`
		);
		await db.execute(sql`insert into persons (id, tenant_id, email, display_name, auth_source)
			values (${LENA}, ${T}, 'lena@haus-a.test', 'Lena', 'local')`);
		await db.execute(
			sql`insert into local_credentials (person_id, password_hash) values (${LENA}, 'x')`
		);
		await db.execute(sql`insert into passkeys (id, person_id, public_key, name)
			values ('pk-lena', ${LENA}, '\\x00', 'Schlüssel')`);
	});

	beforeEach(async () => {
		werte.clear();
		await db.execute(sql`delete from audit_log`);
		await local.startPending(cookies, LENA, 'mfa', '/');
	});

	it('zweiter Faktor: höchstens 30 Anfragen je IP in 10 Minuten', async () => {
		const status: number[] = [];
		for (let i = 0; i < 32; i++)
			status.push((await anmelden(ereignis({ aktion: 'anmelden-optionen' }, '192.0.2.10'))).status);
		expect(status).toEqual([...Array(30).fill(200), 429, 429]);
		const r = await anmelden(ereignis({ aktion: 'anmelden-optionen' }, '192.0.2.10'));
		expect((await r.json()).warten).toBeGreaterThan(0);
		// Eine andere Adresse ist nicht betroffen
		const andere = await anmelden(ereignis({ aktion: 'anmelden-optionen' }, '192.0.2.11'));
		expect(andere.status).toBe(200);
	});

	it('zweiter Faktor: gleichzeitige Antworten lösen die Challenge nur einmal ein', async () => {
		await anmelden(ereignis({ aktion: 'anmelden-optionen' }, '192.0.2.12'));
		const pruefen = (antwort: unknown) =>
			anmelden(ereignis({ aktion: 'anmelden', antwort }, '192.0.2.12'));
		const alle = await Promise.all(Array.from({ length: 10 }, () => pruefen(ANTWORT)));
		expect(alle.map((r) => r.status)).toEqual(Array(10).fill(400));
		expect(await protokoll('login.local.second_factor_failed')).toBe(1);
		// Ohne neue Challenge kommt nichts dazu, auch mit unbrauchbarer Antwort
		for (const antwort of [ANTWORT, null, undefined, 5, {}, { id: 5 }, { id: 'a\0b' }])
			expect((await pruefen(antwort)).status).toBe(400);
		expect(await protokoll('login.local.second_factor_failed')).toBe(1);
		await anmelden(ereignis({ aktion: 'anmelden-optionen' }, '192.0.2.12'));
		expect((await pruefen(null)).status).toBe(400);
		expect(await protokoll('login.local.second_factor_failed')).toBe(2);
	});

	it('Log: der Grund steht in einer kurzen Zeile', async () => {
		const { meldung } = await import('./passkey.ts');
		const text = meldung(new Error(`grund\n{"level":"error"}\r\u2028${'x'.repeat(5000)}`));
		expect(text).toMatch(/^grund \{/);
		expect(text).not.toMatch(/[\r\n\u2028]/);
		expect(text).toHaveLength(200);
	});

	it('Bestätigen: höchstens 30 Anfragen je Person, auch über mehrere Adressen', async () => {
		const status: number[] = [];
		for (let i = 0; i < 31; i++) {
			const ip = `192.0.2.${20 + i}`;
			const o = await bestaetigen(ereignis({ aktion: 'optionen' }, ip));
			status.push(o.status);
			await bestaetigen(ereignis({ aktion: 'pruefen', antwort: ANTWORT }, ip));
		}
		expect(status).toEqual([...Array(30).fill(200), 429]);
		expect(await protokoll('reauth.failed')).toBe(30);
	});
});
