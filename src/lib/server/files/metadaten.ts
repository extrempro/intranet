/**
 * Bilder ohne Metadaten (Aufnahmeort, Gerät, Namen) für die Infoterminals (Kap. 8.18).
 * Bilddaten bleiben unverändert; bei JPEG bleibt nur die Drehung erhalten.
 * Nicht lesbare Dateien ergeben null, dann wird nichts ausgeliefert.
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

/** Drehung (Tag 0x0112) aus einem EXIF-Segment; 1 = keine */
function drehung(exif: Buffer): number {
	const tiff = exif.subarray(6);
	const le = tiff.toString('latin1', 0, 2) === 'II';
	const u16 = (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
	const u32 = (o: number) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
	try {
		const ifd = u32(4);
		for (let i = 0; i < u16(ifd); i++) {
			const o = ifd + 2 + i * 12;
			if (u16(o) !== 0x0112) continue;
			const wert = u16(o + 8);
			return wert >= 1 && wert <= 8 ? wert : 1;
		}
	} catch {
		// unvollständiges EXIF: ohne Drehung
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

function jpeg(b: Buffer): Buffer | null {
	if (b.readUInt16BE(0) !== 0xffd8) return null;
	const kopf: Buffer[] = [];
	let dreh = 1;
	let i = 2;
	for (;;) {
		if (b[i] !== 0xff) return null;
		while (b[i + 1] === 0xff) i++;
		const marke = b[i + 1];
		const ende = i + 2 + b.readUInt16BE(i + 2);
		if (ende > b.length) return null;
		const teil = b.subarray(i, ende);
		// Beginn der Bilddaten: bis zum Endezeichen übernehmen, Angehängtes fällt weg
		if (marke === 0xda) break;
		const name = teil.toString('latin1', 4, 16);
		if (marke === 0xe1 && name.startsWith('Exif\0\0')) dreh = drehung(teil.subarray(4));
		// APP0 (JFIF), Farbprofil und Adobe-Farbangabe braucht die Anzeige; sonst weg
		const app = marke >= 0xe0 && marke <= 0xef;
		const noetig =
			(marke === 0xe0 && name.startsWith('JFIF\0')) ||
			(marke === 0xe2 && name.startsWith('ICC_PROFILE\0')) ||
			(marke === 0xee && name.startsWith('Adobe'));
		if (marke !== 0xfe && (!app || noetig)) kopf.push(teil);
		i = ende;
	}
	// Mehrere Durchläufe (progressiv) sind durch weitere Segmente getrennt: Ende suchen
	let j = i;
	const daten: Buffer[] = [];
	while (j < b.length) {
		const marke = b[j + 1];
		if (b[j] !== 0xff) return null;
		if (marke === 0xff) {
			j++;
			continue;
		}
		if (marke === 0xd9) break;
		let ende = j + 2 + b.readUInt16BE(j + 2);
		if (marke === 0xda)
			while (
				ende < b.length &&
				!(b[ende] === 0xff && b[ende + 1] !== 0 && !(b[ende + 1] >= 0xd0 && b[ende + 1] <= 0xd7))
			)
				ende++;
		const app = marke >= 0xe0 && marke <= 0xef;
		if (marke !== 0xfe && !app) daten.push(b.subarray(j, Math.min(ende, b.length)));
		j = ende;
	}
	return Buffer.concat([
		b.subarray(0, 2),
		...(dreh > 1 ? [nurDrehung(dreh)] : []),
		...kopf,
		...daten,
		Buffer.from([0xff, 0xd9])
	]);
}

const PNG_WEG = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function png(b: Buffer): Buffer | null {
	if (b.toString('latin1', 1, 4) !== 'PNG') return null;
	const teile = [b.subarray(0, 8)];
	for (let i = 8; i < b.length;) {
		const typ = b.toString('latin1', i + 4, i + 8);
		const ende = i + 12 + b.readUInt32BE(i);
		if (ende > b.length) return null;
		if (!PNG_WEG.has(typ)) teile.push(b.subarray(i, ende));
		if (typ === 'IEND') return Buffer.concat(teile);
		i = ende;
	}
	return null;
}

function webp(b: Buffer): Buffer | null {
	if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
	const teile: Buffer[] = [];
	const schluss = Math.min(b.length, 8 + b.readUInt32LE(4));
	for (let i = 12; i + 8 <= schluss;) {
		const typ = b.toString('latin1', i, i + 4);
		const laenge = b.readUInt32LE(i + 4);
		const ende = i + 8 + laenge + (laenge % 2);
		if (i + 8 + laenge > b.length) return null;
		if (typ !== 'EXIF' && typ !== 'XMP ') {
			const teil = Buffer.from(b.subarray(i, ende));
			// Kennzeichen „enthält EXIF/XMP“ löschen
			if (typ === 'VP8X') teil[8] &= ~0b1100;
			teile.push(teil);
		}
		i = ende;
	}
	if (!teile.length) return null;
	const kopf = Buffer.from(b.subarray(0, 12));
	kopf.writeUInt32LE(4 + teile.reduce((n, t) => n + t.length, 0), 4);
	return Buffer.concat([kopf, ...teile]);
}
