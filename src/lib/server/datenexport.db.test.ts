/**
 * Datenexport (Kap. 15): Inhalt des ZIP, keine Geheimnisse, keine fremden
 * Gespräche; Rechte der beiden Routen. Läuft nur mit TEST_DATABASE_URL;
 * eigene Datenbank <name>_datenexport.
 */
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const ICH = '00000000-0000-0000-0000-0000000000d1';
const DU = '00000000-0000-0000-0000-0000000000d2';
const ADMIN = '00000000-0000-0000-0000-0000000000d3';
const FREMD = '00000000-0000-0000-0000-0000000000d4';
const ABT = '00000000-0000-0000-0000-0000000000e1';
const G1 = '00000000-0000-0000-0000-0000000000f1';
const G2 = '00000000-0000-0000-0000-0000000000f2';

/** ZIP ohne Kompression (src/lib/server/zip.ts) auslesen */
function entpacken(zip: Uint8Array): Record<string, string> {
	const b = Buffer.from(zip);
	const out: Record<string, string> = {};
	let o = 0;
	while (b.readUInt32LE(o) === 0x04034b50) {
		const groesse = b.readUInt32LE(o + 18);
		const n = b.readUInt16LE(o + 26);
		const extra = b.readUInt16LE(o + 28);
		const name = b.subarray(o + 30, o + 30 + n).toString('utf8');
		const start = o + 30 + n + extra;
		out[name] = b.subarray(start, start + groesse).toString('utf8');
		o = start + groesse;
	}
	return out;
}

type Locals = Record<string, unknown>;
type Handler = (e: {
	locals: Locals;
	request: Request;
	params: Record<string, string>;
	getClientAddress: () => string;
}) => Promise<Response>;

describe.skipIf(!url)('Datenexport', () => {
	let db: typeof import('./db/index.ts').db;
	let exportieren: typeof import('./datenexport.ts').datenexport;
	let loadPrincipal: typeof import('./auth/access.ts').loadPrincipal;
	let selbst: Handler;
	let admin: Handler;

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('./db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'datenexport');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 5).toString('base64');
		db = (await import('./db/index.ts')).db;
		const { runMigrations } = await import('./db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		exportieren = (await import('./datenexport.ts')).datenexport;
		loadPrincipal = (await import('./auth/access.ts')).loadPrincipal;
		selbst = (await import('../../routes/(app)/konto/daten/export/+server.ts'))
			.GET as unknown as Handler;
		admin = (await import('../../routes/(app)/verwaltung/benutzer/[id]/daten/+server.ts'))
			.GET as unknown as Handler;

		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus', 'H', true)`
		);
		await db.execute(sql`
			insert into persons (id, tenant_id, email, display_name, auth_source) values
				(${ICH}, ${T}, 'ich@example.org', 'Ina Beispiel', 'local'),
				(${DU}, ${T}, 'du@example.org', 'Udo Beispiel', 'local'),
				(${ADMIN}, ${T}, 'admin@example.org', 'Ada Admin', 'local'),
				(${FREMD}, ${T}, 'fremd@example.org', 'Fred Fremd', 'local')`);
		await db.execute(sql`
			insert into role_assignments (person_id, role, scope) values (${ADMIN}, 'system_admin', 'all')`);
		await db.execute(sql`
			insert into units (id, tenant_id, type, name, slug) values (${ABT}, ${T}, 'abteilung', 'Technik', 'technik')`);
		await db.execute(sql`
			insert into unit_members (unit_id, person_id, is_primary) values (${ABT}, ${ICH}, true)`);
		await db.execute(sql`
			insert into local_credentials (person_id, password_hash, totp_secret_enc)
			values (${ICH}, 'GEHEIMER-HASH', 'GEHEIMES-TOTP')`);
		await db.execute(sql`
			insert into sessions (id, person_id, auth_method, expires_at)
			values ('GEHEIME-SITZUNG', ${ICH}, 'local', now() + interval '1 day')`);
		await db.execute(sql`
			insert into push_subscriptions (person_id, endpoint, p256dh, auth, label)
			values (${ICH}, 'https://fcm.googleapis.com/GEHEIMER-ENDPUNKT', 'GEHEIM-P256', 'GEHEIM-AUTH', 'Handy')`);
		await db.execute(sql`
			insert into conversations (id, kind, subject) values
				(${G1}, 'direkt', 'Unser Gespräch'), (${G2}, 'direkt', 'Fremdes Gespräch')`);
		await db.execute(sql`
			insert into conversation_members (conversation_id, person_id) values
				(${G1}, ${ICH}), (${G1}, ${DU}), (${G2}, ${DU}), (${G2}, ${FREMD})`);
		await db.execute(sql`
			insert into messages (conversation_id, author_id, body) values
				(${G1}, ${ICH}, 'Hallo von mir'), (${G1}, ${DU}, 'Antwort von dir'),
				(${G2}, ${FREMD}, 'Nicht für Ina')`);
		await db.execute(sql`
			insert into news (unit_id, tenant_id, title, body_html, body_text, created_by, publish_at)
			values (${ABT}, ${T}, 'Mein Beitrag', '<p>Inhalt</p>', 'Inhalt', ${ICH}, now())`);
		await db.execute(sql`
			insert into notifications (person_id, topic, title, link) values (${ICH}, 'neuigkeiten', 'Hinweis für Ina', '/x')`);
	});

	it('enthält die Daten der Person und ganze eigene Gespräche', async () => {
		const { name, data } = await exportieren(ICH, new Date('2026-12-14T10:00:00Z'));
		expect(name).toBe('meine-daten-2026-12-14.zip');
		const d = entpacken(data);
		expect(Object.keys(d)).toEqual(
			expect.arrayContaining([
				'lies-mich.txt',
				'person.json',
				'einstellungen.json',
				'anmeldung.json',
				'protokoll.json',
				'benachrichtigungen.json',
				'nachrichten.json',
				'beitraege.json',
				'beteiligung.json'
			])
		);
		const person = JSON.parse(d['person.json']);
		expect(person.profil.email).toBe('ich@example.org');
		expect(person.mitgliedschaften[0].name).toBe('Technik');
		const gespraeche = JSON.parse(d['nachrichten.json']).gespraeche;
		expect(gespraeche).toHaveLength(1);
		expect(gespraeche[0].nachrichten.map((n: { body: string }) => n.body)).toEqual([
			'Hallo von mir',
			'Antwort von dir'
		]);
		expect(JSON.parse(d['beitraege.json']).neuigkeiten[0].title).toBe('Mein Beitrag');
		expect(JSON.parse(d['benachrichtigungen.json'])[0].title).toBe('Hinweis für Ina');
		const anmeldung = JSON.parse(d['anmeldung.json']);
		expect(anmeldung.lokales_konto.passwort_gesetzt).toBe(true);
		expect(anmeldung.fehlversuche_an_unbekannten_geraeten).toBeNull();
		expect(anmeldung.push_geraete[0].label).toBe('Handy');
	});

	it('keine Geheimnisse und keine fremden Gespräche', async () => {
		const alles = Object.values(entpacken((await exportieren(ICH)).data)).join('\n');
		for (const geheim of [
			'GEHEIMER-HASH',
			'GEHEIMES-TOTP',
			'GEHEIME-SITZUNG',
			'GEHEIMER-ENDPUNKT',
			'GEHEIM-P256',
			'GEHEIM-AUTH',
			'Fremdes Gespräch',
			'Nicht für Ina',
			'fremd@example.org'
		])
			expect(alles, geheim).not.toContain(geheim);
	});

	async function locals(wer: string, bestaetigt: boolean, ansicht = false): Promise<Locals> {
		const principal = await loadPrincipal({ id: wer, tenantId: T });
		return {
			person: { id: wer, tenantId: T, displayName: wer === ADMIN ? 'Ada Admin' : 'Ina Beispiel' },
			session: { id: 's', authMethod: 'local', confirmedAt: bestaetigt ? new Date() : null },
			principal: ansicht ? { ...principal, ansicht: true } : principal,
			ansicht: ansicht
				? { adminId: ADMIN, adminName: 'Ada Admin', name: 'Ina', bis: new Date() }
				: null
		};
	}
	const event = (l: Locals, id = '', site = 'same-origin') => ({
		locals: l,
		request: new Request('http://localhost/x', { headers: { 'sec-fetch-site': site } }),
		params: { id },
		getClientAddress: () => '192.0.2.1'
	});
	const status = async (fn: () => Promise<Response>) => {
		try {
			return (await fn()).status;
		} catch (e) {
			return (e as { status: number }).status;
		}
	};

	it('eigener Export: nur bestätigt, nie in der Ansicht, im Protokoll', async () => {
		expect(await status(async () => selbst(event(await locals(ICH, false))))).toBe(303);
		expect(await status(async () => selbst(event(await locals(ICH, true, true))))).toBe(403);
		const r = await selbst(event(await locals(ICH, true)));
		expect(r.status).toBe(200);
		expect(r.headers.get('content-type')).toBe('application/zip');
		expect(r.headers.get('content-disposition')).toMatch(/^attachment; filename="meine-daten-/);
		expect(r.headers.get('cache-control')).toBe('private, no-store');
		const [{ n }] = await db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'datenexport' and actor_id = ${ICH}`
		);
		expect(n).toBe(1);
	});

	it('Export durch System-Admin: nur System-Admins, bestätigt; Hinweis an die Person', async () => {
		expect(await status(async () => admin(event(await locals(DU, true), ICH)))).toBe(403);
		expect(await status(async () => admin(event(await locals(ADMIN, false), ICH)))).toBe(303);
		expect(await status(async () => admin(event(await locals(ADMIN, true), 'kein-guid')))).toBe(
			404
		);
		expect(
			await status(async () =>
				admin(event(await locals(ADMIN, true), '00000000-0000-0000-0000-0000000000ff'))
			)
		).toBe(404);
		const r = await admin(event(await locals(ADMIN, true), ICH));
		expect(r.status).toBe(200);
		expect(entpacken(new Uint8Array(await r.arrayBuffer()))['person.json']).toContain(
			'ich@example.org'
		);
		const hinweis = await db.execute<{ title: string; topic: string }>(
			sql`select title, topic from notifications where person_id = ${ICH} and topic = 'ansicht'`
		);
		expect(hinweis).toHaveLength(1);
		expect(hinweis[0].title).toMatch(/^Ada Admin hat eine Kopie deiner Daten erstellt/);
		const [{ n }] = await db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'datenexport' and actor_id = ${ADMIN} and entity_id = ${ICH}`
		);
		expect(n).toBe(1);
	});

	it('von einer fremden Seite ausgelöst: 403, kein Protokoll, kein Hinweis', async () => {
		const vorher = await db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'datenexport'`
		);
		for (const site of ['cross-site', 'same-site'])
			expect(await status(async () => admin(event(await locals(ADMIN, true), ICH, site)))).toBe(
				403
			);
		expect(await status(async () => selbst(event(await locals(ICH, true), '', 'cross-site')))).toBe(
			403
		);
		const nachher = await db.execute<{ n: number }>(
			sql`select count(*)::int as n from audit_log where action = 'datenexport'`
		);
		expect(nachher[0].n).toBe(vorher[0].n);
		// Direkter Aufruf (Adresszeile) ist erlaubt
		expect(await status(async () => selbst(event(await locals(FREMD, true), '', 'none')))).toBe(
			200
		);
	});

	it('Postfach-Antworten nur mit dem Namen des Postfachs, fremde Adressen nicht', async () => {
		const G3 = '00000000-0000-0000-0000-0000000000f3';
		await db.execute(
			sql`insert into conversations (id, kind, subject, role_box) values (${G3}, 'anfrage', 'Frage an Moderation', 'moderation')`
		);
		await db.execute(
			sql`insert into conversation_members (conversation_id, person_id) values (${G3}, ${ICH})`
		);
		await db.execute(sql`
			insert into messages (conversation_id, author_id, as_role, body) values
				(${G3}, ${DU}, true, 'Antwort der Moderation')`);
		await db.execute(sql`
			insert into audit_log (category, action, actor_id, entity_type, entity_id, details, ip_prefix)
			values ('admin', 'person.update', ${ADMIN}, 'person', ${ICH}, '{"feld":"position"}', '198.51.100.0/24')`);
		const d = entpacken((await exportieren(ICH)).data);
		const g = JSON.parse(d['nachrichten.json']).gespraeche.find(
			(x: { subject: string }) => x.subject === 'Frage an Moderation'
		);
		expect(g.nachrichten[0].von).not.toBe('Udo Beispiel');
		expect(g.nachrichten[0].von).toMatch(/Moderation/);
		expect(g.beteiligte).toEqual(['Ina Beispiel']);
		expect(d['protokoll.json']).not.toContain('198.51.100.0/24');
		// Postfach-Antworten erscheinen beim Verfasser
		const du = JSON.parse(entpacken((await exportieren(DU)).data)['nachrichten.json']);
		expect(JSON.stringify(du)).toContain('Antwort der Moderation');
	});

	it('höchstens 5 Exporte je Stunde', async () => {
		const l = await locals(DU, true);
		const ergebnisse = [];
		for (let i = 0; i < 6; i++) ergebnisse.push(await status(async () => selbst(event(l))));
		expect(ergebnisse.slice(0, 5).every((s) => s === 200)).toBe(true);
		expect(ergebnisse[5]).toBe(429);
	});
});
