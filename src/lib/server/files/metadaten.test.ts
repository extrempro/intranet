import { describe, expect, it } from 'vitest';
import { ohneMetadaten } from './metadaten.ts';

const seg = (marke: number, inhalt: Buffer) => {
	const k = Buffer.from([0xff, marke, 0, 0]);
	k.writeUInt16BE(inhalt.length + 2, 2);
	return Buffer.concat([k, inhalt]);
};
/** EXIF (II) mit Drehung 6 und einem Text dahinter */
const exif = Buffer.concat([
	Buffer.from('Exif\0\0II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\0\0\0\0', 'latin1'),
	Buffer.from('GEHEIMER-ORT')
]);
const text = (b: Uint8Array | null) => Buffer.from(b!).toString('latin1');

describe('ohneMetadaten', () => {
	it('JPEG: EXIF, Kommentar und Angehängtes weg, Drehung, Farbprofil und alle Durchläufe bleiben', () => {
		const scan = (n: number) =>
			Buffer.concat([
				seg(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
				Buffer.from([n, 0xff, 0, n, 0xff, 0xd0, n])
			]);
		const datei = Buffer.concat([
			Buffer.from([0xff, 0xd8]),
			seg(0xe0, Buffer.from('JFIF\0rest')),
			seg(0xe1, exif),
			seg(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0GEHEIMER-ORT')),
			seg(0xe2, Buffer.from('ICC_PROFILE\0farbe')),
			seg(0xe2, Buffer.from('MPF\0GEHEIMER-ORT')),
			seg(0xed, Buffer.from('Photoshop GEHEIMER-ORT')),
			seg(0xfe, Buffer.from('GEHEIMER-ORT')),
			seg(0xdb, Buffer.from('tabelle1')),
			scan(1),
			seg(0xc4, Buffer.from('tabelle2')),
			scan(2),
			Buffer.from([0xff, 0xd9]),
			Buffer.from('GEHEIMER-ORT')
		]);
		const r = ohneMetadaten(datei, 'jpeg');
		const s = text(r);
		expect(s).not.toContain('GEHEIMER-ORT');
		for (const t of ['JFIF', 'ICC_PROFILE\0farbe', 'tabelle1', 'tabelle2']) expect(s).toContain(t);
		expect(s).toContain(scan(1).toString('latin1'));
		expect(s).toContain(scan(2).toString('latin1'));
		expect(s).toContain('\x01\x12\0\x03\0\0\0\x01\0\x06');
		expect(s.endsWith('\xff\xd9')).toBe(true);
		// ein zweiter Durchgang ändert nichts mehr
		expect(text(ohneMetadaten(r!, 'jpeg'))).toBe(s);
	});

	it('PNG und WebP: Textfelder und EXIF weg, Bilddaten bleiben', () => {
		const c = (t: string, d: string) => {
			const k = Buffer.alloc(4);
			k.writeUInt32BE(d.length);
			return Buffer.concat([k, Buffer.from(t + d + 'crc!')]);
		};
		const png = Buffer.concat([
			Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]),
			c('IHDR', 'kopf'),
			c('tEXt', 'GEHEIMER-ORT'),
			c('eXIf', 'GEHEIMER-ORT'),
			c('IDAT', 'bild'),
			c('IEND', ''),
			Buffer.from('GEHEIMER-ORT')
		]);
		const p = text(ohneMetadaten(png, 'png'));
		expect(p).not.toContain('GEHEIMER-ORT');
		expect(p).toContain('IDATbild');

		const w = (t: string, d: string) => {
			const k = Buffer.alloc(4);
			k.writeUInt32LE(d.length);
			return Buffer.concat([
				Buffer.from(t),
				k,
				Buffer.from(d, 'latin1'),
				Buffer.alloc(d.length % 2)
			]);
		};
		const inhalt = Buffer.concat([
			Buffer.from('WEBP'),
			w('VP8X', '\x1c123456789'),
			w('VP8 ', 'bild!'),
			w('EXIF', 'GEHEIMER-ORT'),
			w('XMP ', 'GEHEIMER-ORT')
		]);
		const g = Buffer.alloc(4);
		g.writeUInt32LE(inhalt.length);
		const r = ohneMetadaten(Buffer.concat([Buffer.from('RIFF'), g, inhalt]), 'webp')!;
		expect(text(r)).not.toContain('GEHEIMER-ORT');
		expect(text(r)).toContain('bild!');
		expect(r[20]).toBe(0x10);
		expect(Buffer.from(r).readUInt32LE(4)).toBe(r.length - 8);
	});

	it('Unlesbares und andere Arten ergeben nichts', () => {
		for (const kind of ['jpeg', 'png', 'webp', 'pdf', 'docx']) {
			expect(ohneMetadaten(Buffer.from('kein Bild'), kind)).toBeNull();
			expect(ohneMetadaten(new Uint8Array(), kind)).toBeNull();
		}
	});
});
