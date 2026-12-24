import { crc32 } from 'node:zlib';

/**
 * Bilder nur mit dem, was die Anzeige braucht (Kap. 16): ohne EXIF, XMP, Texte
 * Vorschaubilder und Angehängtes. Bilddaten bleiben unverändert; bei JPEG und PNG
 * bleibt die Drehung erhalten. Ohne Bildbibliothek, rein in TypeScript.
 * Nicht lesbare Dateien ergeben null; der Aufrufer liefert dann nichts aus.
 */

export function ohneMetadaten(data: Uint8Array, kind: string): Buffer | null {
	const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
	try {
		if (kind === 'jpeg') return jpeg(b);
		if (kind === 'png') return png(b);
		if (kind === 'webp') return webp(b);
	} catch {
		// abgeschnittene oder beschädigte Datei
	}
	return null;
}

/** Ergebnis in einem Puffer: Dateien mit Millionen kleiner Abschnitte kosten keinen Speicher */
class Ausgabe {
	readonly #puffer: Buffer;
	laenge = 0;
	constructor(hoechstens: number) {
		this.#puffer = Buffer.alloc(hoechstens);
	}
	dazu(teil: Uint8Array) {
		this.#puffer.set(teil, this.laenge);
		this.laenge += teil.length;
	}
	fertig(): Buffer {
		return this.#puffer.subarray(0, this.laenge);
	}
}

/** Drehung (Tag 0x0112) aus EXIF-Daten im TIFF-Format; 1 = keine */
function drehung(tiff: Buffer): number {
	const le = tiff.toString('latin1', 0, 2) === 'II';
	const u16 = (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
	if (tiff.length < 8) return 1;
	const ifd = le ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
	if (ifd + 2 > tiff.length) return 1;
	const ende = Math.min(tiff.length, ifd + 2 + u16(ifd) * 12);
	for (let o = ifd + 2; o + 10 <= ende; o += 12) {
		if (u16(o) !== 0x0112) continue;
		const wert = u16(o + 8);
		return wert >= 1 && wert <= 8 ? wert : 1;
	}
	return 1;
}

/** Kleinstes EXIF-Segment, das nur die Drehung enthält */
function nurDrehung(wert: number): Buffer {
	const s = Buffer.alloc(36);
	s.writeUInt16BE(0xffe1, 0);
	s.writeUInt16BE(34, 2);
	s.write('Exif\0\0MM', 4, 'latin1');
	s.writeUInt16BE(42, 12);
	s.writeUInt32BE(8, 14);
	s.writeUInt16BE(1, 18);
	s.writeUInt16BE(0x0112, 20);
	s.writeUInt16BE(3, 22);
	s.writeUInt32BE(1, 24);
	s.writeUInt16BE(wert, 28);
	return s;
}

/** Marken, die zum Bild gehören: Bildkopf (SOF), Tabellen, Zeilenzahl, Restart-Abstand, Durchlauf */
const JPEG_BLEIBT = new Set([
	...[0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf],
	...[0xc4, 0xcc, 0xdb, 0xdc, 0xdd, 0xda]
]);

/** JFIF, Farbprofil und Adobe-Farbangabe braucht die Anzeige; null = fällt weg */
function appSegment(teil: Buffer): Buffer | null {
	const name = teil.toString('latin1', 4, 16);
	const gekuerzt = (inhalt: number) => {
		if (teil.length <= 4 + inhalt) return teil;
		const kurz = Buffer.from(teil.subarray(0, 4 + inhalt));
		kurz.writeUInt16BE(2 + inhalt, 2);
		return kurz;
	};
	if (teil[1] === 0xe2 && name.startsWith('ICC_PROFILE\0')) return teil;
	if (teil[1] === 0xee && name.startsWith('Adobe')) return gekuerzt(12);
	if (teil[1] === 0xe0 && name.startsWith('JFIF\0')) {
		// ohne eingebettetes Vorschaubild (Maße 0 × 0)
		const kopf = gekuerzt(14);
		if (kopf !== teil) kopf.fill(0, 16, 18);
		return kopf;
	}
	return null;
}

const istApp = (marke: number) => marke >= 0xe0 && marke <= 0xef;

/** Ende der Bilddaten eines Durchlaufs: nächste Marke außer 0xFF00 und Restart */
function scanEnde(b: Buffer, ab: number): number {
	for (let i = b.indexOf(0xff, ab); i !== -1; i = b.indexOf(0xff, i + 1)) {
		const m = b[i + 1];
		if (m !== 0 && !(m >= 0xd0 && m <= 0xd7)) return i;
	}
	return b.length;
}

function jpeg(b: Buffer): Buffer | null {
	if (b.readUInt16BE(0) !== 0xffd8) return null;
	// Drehung zuerst suchen: Das Segment gehört vor alle anderen
	let dreh = 0;
	let start = 0;
	for (let i = 2; !start;) {
		if (b[i] !== 0xff) return null;
		if (b[i + 1] === 0xff) {
			i++;
			continue;
		}
		const ende = i + 2 + b.readUInt16BE(i + 2);
		if (ende > b.length) return null;
		// wie im Browser zählt das erste EXIF-Segment
		if (!dreh && b[i + 1] === 0xe1 && b.toString('latin1', i + 4, i + 10) === 'Exif\0\0')
			dreh = drehung(b.subarray(i + 10, ende));
		if (b[i + 1] === 0xda) start = i;
		i = ende;
	}
	const aus = new Ausgabe(b.length + 38);
	aus.dazu(b.subarray(0, 2));
	if (dreh > 1) aus.dazu(nurDrehung(dreh));
	// Bis zum Endezeichen übernehmen, Angehängtes fällt weg. Mehrere Durchläufe
	// (progressiv) sind durch weitere Segmente getrennt.
	for (let i = 2; i + 4 <= b.length;) {
		if (b[i] !== 0xff) return null;
		const marke = b[i + 1];
		if (marke === 0xff) {
			i++;
			continue;
		}
		if (marke === 0xd9) break;
		let ende = i + 2 + b.readUInt16BE(i + 2);
		if (marke === 0xda) ende = scanEnde(b, ende);
		const teil = b.subarray(i, Math.min(ende, b.length));
		if (JPEG_BLEIBT.has(marke)) aus.dazu(teil);
		else if (istApp(marke) && i < start) {
			const app = appSegment(teil);
			if (app) aus.dazu(app);
		}
		i = ende;
	}
	aus.dazu(Buffer.from([0xff, 0xd9]));
	return aus.fertig();
}

/** Bildteile, Farbe, Transparenz, Auflösung und Animation; alles andere fällt weg */
const PNG_BLEIBT = new Set([
	...['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND', 'acTL', 'fcTL', 'fdAT'],
	...['cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB', 'cICP', 'mDCV', 'cLLI', 'bKGD', 'pHYs']
]);

/** eXIf-Abschnitt, der nur die Drehung enthält */
function pngDrehung(wert: number): Buffer {
	const inhalt = Buffer.concat([Buffer.from('eXIf'), nurDrehung(wert).subarray(10)]);
	const s = Buffer.alloc(inhalt.length + 8);
	s.writeUInt32BE(inhalt.length - 4, 0);
	s.set(inhalt, 4);
	s.writeUInt32BE(crc32(inhalt), s.length - 4);
	return s;
}

function png(b: Buffer): Buffer | null {
	if (b.toString('latin1', 1, 4) !== 'PNG') return null;
	const aus = new Ausgabe(b.length + 38);
	aus.dazu(b.subarray(0, 8));
	let dreh = 0;
	for (let i = 8; i < b.length;) {
		const typ = b.toString('latin1', i + 4, i + 8);
		const ende = i + 12 + b.readUInt32BE(i);
		if (ende > b.length) return null;
		if (PNG_BLEIBT.has(typ)) aus.dazu(b.subarray(i, ende));
		if (typ === 'eXIf' && !dreh) {
			dreh = drehung(b.subarray(i + 8, ende - 4));
			if (dreh > 1) aus.dazu(pngDrehung(dreh));
		}
		if (typ === 'IEND') return aus.fertig();
		i = ende;
	}
	return null;
}

const WEBP_BLEIBT = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);
const WEBP_EINZELBILD = new Set(['VP8 ', 'VP8L', 'ALPH']);

/** Abschnitte ab `von` übernehmen, die in `bleibt` stehen; false = beschädigt */
function webpTeile(b: Buffer, von: number, bis: number, bleibt: Set<string>, aus: Ausgabe) {
	for (let i = von; i + 8 <= bis;) {
		const typ = b.toString('latin1', i, i + 4);
		const laenge = b.readUInt32LE(i + 4);
		const ende = i + 8 + laenge;
		// Abschnitte eines Einzelbilds dürfen nicht über dieses hinausreichen
		if (ende > (bleibt === WEBP_EINZELBILD ? bis : b.length)) return false;
		if (bleibt.has(typ)) {
			const o = aus.laenge;
			if (typ === 'ANMF') {
				// Einzelbild: 16 Bytes Lage und Dauer, danach eigene Abschnitte
				const kopf = Math.min(ende, i + 24);
				aus.dazu(b.subarray(i, kopf));
				if (!webpTeile(b, kopf, ende, WEBP_EINZELBILD, aus)) return false;
				aus.fertig().writeUInt32LE(aus.laenge - o - 8, o + 4);
			} else aus.dazu(b.subarray(i, ende));
			// Füllbyte ungerader Abschnitte immer als 0
			if ((aus.laenge - o) % 2) aus.dazu(Buffer.alloc(1));
			// Kennzeichen „enthält EXIF/XMP“ löschen
			if (typ === 'VP8X' && laenge) aus.fertig()[o + 8] &= ~0b1100;
		}
		i = ende + (laenge % 2);
	}
	return true;
}

function webp(b: Buffer): Buffer | null {
	if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
	const aus = new Ausgabe(b.length + 2);
	aus.dazu(b.subarray(0, 12));
	const schluss = Math.min(b.length, 8 + b.readUInt32LE(4));
	if (!webpTeile(b, 12, schluss, WEBP_BLEIBT, aus)) return null;
	if (aus.laenge === 12) return null;
	const fertig = aus.fertig();
	fertig.writeUInt32LE(fertig.length - 8, 4);
	return fertig;
}
