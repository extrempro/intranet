/**
 * Push auf dem Sperrbildschirm (Kap. 11.1): was tatsächlich an den Push-Dienst
 * geht. web-push ist ersetzt; geprüft wird die Payload. Läuft nur mit
 * TEST_DATABASE_URL; eigene Datenbank <name>_pushsperre.
 */
import { sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const gesendet: { body: string }[] = [];
vi.mock('web-push', () => ({
	generateVAPIDKeys: () => ({ publicKey: 'p'.repeat(87), privateKey: 'q'.repeat(43) }),
	sendNotification: async (_sub: unknown, body: string) => {
		gesendet.push({ body });
		return { statusCode: 201 };
	},
	WebPushError: class extends Error {
		statusCode = 0;
	}
}));

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const P = '00000000-0000-0000-0000-0000000000b1';

describe.skipIf(!url)('Push auf dem Sperrbildschirm', () => {
	let db: typeof import('./db/index.ts').db;
	let push: typeof import('./push.ts');
	let notify: typeof import('./notify.ts');

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('./db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'pushsperre');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 9).toString('base64');
		db = (await import('./db/index.ts')).db;
		const { runMigrations } = await import('./db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		push = await import('./push.ts');
		notify = await import('./notify.ts');
		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus', 'H', true)`
		);
		await db.execute(sql`
			insert into persons (id, tenant_id, email, display_name, auth_source) values
				(${P}, ${T}, 'p@example.org', 'Pia', 'local')`);
		await db.execute(sql`
			insert into push_subscriptions (person_id, endpoint, p256dh, auth) values
				(${P}, 'https://fcm.googleapis.com/fcm/send/abc', ${'k'.repeat(87)}, ${'a'.repeat(22)})`);
	});

	beforeEach(async () => {
		gesendet.length = 0;
		await db.execute(sql`delete from notifications`);
	});

	async function faellig(liste: { topic: string; title: string; detail?: string }[]) {
		for (const n of liste)
			await db.execute(sql`
				insert into notifications (person_id, topic, title, detail, link, push)
				values (${P}, ${n.topic}, ${n.title}, ${n.detail ?? null}, '/x', 'pending')`);
		await push.sendDuePushes();
		expect(gesendet).toHaveLength(1);
		return JSON.parse(gesendet[0].body) as {
			title: string;
			body: string;
			link: string;
			tag: string;
		};
	}

	it('ohne gespeicherte Einstellung: öffentlicher Titel ja, Nachricht nein', async () => {
		expect(
			await faellig([{ topic: 'neuigkeiten', title: 'Neue Kantine', detail: 'IT' }])
		).toMatchObject({
			title: 'Neue Kantine',
			body: 'IT'
		});
		gesendet.length = 0;
		const n = await faellig([{ topic: 'nachrichten', title: 'Geheimer Betreff', detail: 'Pia' }]);
		expect(n).toMatchObject({ title: 'Neue Nachricht im Intranet', body: '' });
		expect(JSON.stringify(n)).not.toMatch(/Geheim|Pia/);
	});

	it('Sammelnachricht: nur erlaubte Titel, Link auf die Übersicht', async () => {
		const n = await faellig([
			{ topic: 'intern', title: 'Geheim intern' },
			{ topic: 'neuigkeiten', title: 'Offen' }
		]);
		expect(n).toMatchObject({
			title: '2 neue Benachrichtigungen',
			body: 'Offen',
			link: '/benachrichtigungen',
			tag: 'sammlung'
		});
		expect(JSON.stringify(n)).not.toContain('Geheim');
	});

	it('Schalter aus: auch Dringendes ohne Titel', async () => {
		const vorher = await notify.getNotify(P);
		await notify.setNotify(P, { ...vorher, pushInhalt: false });
		expect((await notify.getNotify(P)).pushInhalt).toBe(false);
		const n = await faellig([{ topic: 'dringend', title: 'Probe fällt aus', detail: 'IT' }]);
		expect(n).toMatchObject({ title: 'Dringende Meldung im Intranet', body: '' });
		// Abwesenheit speichern behält den Schalter
		await notify.setNotify(P, { ...(await notify.getNotify(P)), absence: null });
		expect((await notify.getNotify(P)).pushInhalt).toBe(false);
	});
});
