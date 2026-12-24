/**
 * Bilder hochladen und ausliefern (Kap. 16): gespeichert und ausgeliefert wird
 * nur, was die Anzeige braucht; das gilt auch für früher gespeicherte Dateien,
 * die selbst unverändert bleiben. Läuft nur mit TEST_DATABASE_URL.
 */
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const ICH = '00000000-0000-0000-0000-0000000000c1';
const FREMD = '00000000-0000-0000-0000-0000000000c2';
const GEHEIM = 'GEHEIMER-ORT';

const seg = (marke: number, inhalt: Buffer) => {
	const k = Buffer.from([0xff, marke, 0, 0]);
	k.writeUInt16BE(inhalt.length + 2, 2);
	return Buffer.concat([k, inhalt]);
};
const jpeg = Buffer.concat([
	Buffer.from([0xff, 0xd8]),
	seg(0xe1, Buffer.from(`Exif\0\0${GEHEIM}`)),
	seg(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
	Buffer.from('bilddaten'),
	Buffer.from([0xff, 0xd9])
]);
const teil = (t: string, d: string) => {
	const k = Buffer.alloc(4);
	k.writeUInt32BE(d.length);
	return Buffer.concat([k, Buffer.from(`${t}${d}crc!`)]);
};
const png = Buffer.concat([
	Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]),
	teil('IHDR', 'kopf'),
	teil('eXIf', GEHEIM),
	teil('IDAT', 'bilddaten'),
	teil('IEND', '')
]);
const inhalt = Buffer.concat([
	Buffer.from('WEBPVP8 \x0a\0\0\0bilddaten!EXIF\x0c\0\0\0'),
	Buffer.from(GEHEIM)
]);
const laenge = Buffer.alloc(4);
laenge.writeUInt32LE(inhalt.length);
const webp = Buffer.concat([Buffer.from('RIFF'), laenge, inhalt]);

describe.skipIf(!url)('Bilder hochladen und ausliefern', () => {
	let store: typeof import('./store.ts');
	let holen: (wer: string, id: string, download?: boolean) => Promise<Response>;

	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('../db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'bilder');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		process.env.ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
		process.env.FILES_DIR = await mkdtemp(join(tmpdir(), 'bilder-'));
		const { db } = await import('../db/index.ts');
		const { runMigrations } = await import('../db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		store = await import('./store.ts');
		const { loadPrincipal } = await import('../auth/access.ts');
		const { GET } = await import('../../../routes/(app)/dateien/[id]/+server.ts');
		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus', 'H', true)`
		);
		await db.execute(sql`
			insert into persons (id, tenant_id, email, display_name, auth_source) values
				(${ICH}, ${T}, 'ich@example.org', 'Ina Beispiel', 'local'),
				(${FREMD}, ${T}, 'fremd@example.org', 'Fred Fremd', 'local')`);
		holen = async (wer, id, download = false) =>
			(GET as unknown as (e: unknown) => Promise<Response>)({
				locals: {
					person: { id: wer, tenantId: T },
					principal: await loadPrincipal({ id: wer, tenantId: T })
				},
				params: { id },
				url: new URL(`http://localhost/dateien/${id}${download ? '?download' : ''}`)
			});
	});

	const faelle = [
		['jpeg', jpeg],
		['png', png],
		['webp', webp]
	] as const;

	it.each(faelle)('%s: neu hochgeladen', async (kind, datei) => {
		const f = await store.storeUpload(new File([datei], `foto.${kind}`), ICH, 'inhalte');
		expect(f.kind).toBe(kind);
		const gespeichert = Buffer.from((await store.readStored(f.id))!.data);
		expect(gespeichert.includes(GEHEIM)).toBe(false);
		expect(gespeichert.includes('bilddaten')).toBe(true);
		expect(f.size).toBe(gespeichert.length);
	});

	it.each(faelle)('%s: früher gespeichert, Ansicht und Download', async (kind, datei) => {
		const f = await store.storeBytes(datei, `foto.${kind}`, kind, ICH, 'inhalte');
		for (const download of [false, true]) {
			const r = await holen(ICH, f.id, download);
			const b = Buffer.from(await r.arrayBuffer());
			expect(b.includes(GEHEIM)).toBe(false);
			expect(b.includes('bilddaten')).toBe(true);
			expect(r.headers.get('content-length')).toBe(String(b.length));
			expect(r.headers.get('content-disposition')).toMatch(download ? /^attachment/ : /^inline/);
		}
		// Die gespeicherte Datei bleibt, wie sie ist
		expect(Buffer.from((await store.readStored(f.id))!.data).equals(datei)).toBe(true);
	});

	it('beschädigte Bilder: Hochladen abgelehnt, Ausliefern ohne Inhalt', async () => {
		const kaputt = png.subarray(0, png.length - 30);
		await expect(store.storeUpload(new File([kaputt], 'a.png'), ICH, 'inhalte')).rejects.toThrow(
			'beschädigt'
		);
		const f = await store.storeBytes(kaputt, 'a.png', 'png', ICH, 'inhalte');
		await expect(holen(ICH, f.id)).rejects.toMatchObject({ status: 422 });
	});

	it('Rechte und andere Dateien unverändert', async () => {
		const b = await store.storeBytes(jpeg, 'a.jpg', 'jpeg', ICH, 'inhalte');
		await expect(holen(FREMD, b.id)).rejects.toMatchObject({ status: 404 });
		const pdf = Buffer.from('%PDF-1.7 Inhalt');
		const f = await store.storeUpload(new File([pdf], 'a.pdf'), ICH, 'inhalte');
		expect(Buffer.from(await (await holen(ICH, f.id)).arrayBuffer()).equals(pdf)).toBe(true);
	});

	it('Profilfoto und Datenexport: auch bei früher gespeicherten Fotos', async () => {
		const { db } = await import('../db/index.ts');
		const { loadPrincipal } = await import('../auth/access.ts');
		const { datenexport } = await import('../datenexport.ts');
		const { GET } = await import('../../../routes/(app)/personen/[id]/foto/+server.ts');
		const f = await store.storeBytes(jpeg, 'profilfoto.jpg', 'jpeg', ICH, 'bilder');
		await db.execute(sql`update persons set photo_file_id = ${f.id} where id = ${ICH}`);
		const r = await (GET as unknown as (e: unknown) => Promise<Response>)({
			locals: {
				person: { id: ICH, tenantId: T },
				principal: await loadPrincipal({ id: ICH, tenantId: T })
			},
			params: { id: ICH }
		});
		const zip = Buffer.from((await datenexport(ICH)).data);
		for (const b of [Buffer.from(await r.arrayBuffer()), zip]) {
			expect(b.includes('bilddaten')).toBe(true);
			expect(b.includes(GEHEIM)).toBe(false);
		}
	});
});
