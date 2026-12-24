import { ohneMetadaten } from './metadaten.ts';

/**
 * WebP ohne Metadaten: entfernt EXIF- und XMP-Chunks (Kamera, Ort, Programm)
 * und löscht die zugehörigen Kennzeichen im VP8X-Kopf. Bilddaten und
 * Animation bleiben unverändert. Ohne Bildbibliothek, rein in TypeScript.
 */
export class WebpError extends Error {}

const ascii = (b: Uint8Array, i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);

export function istAnimiertesWebp(b: Uint8Array): boolean {
	if (b.length < 30 || ascii(b, 0) !== 'RIFF' || ascii(b, 8) !== 'WEBP') return false;
	return ascii(b, 12) === 'VP8X' && (b[20] & 0x02) !== 0;
}

export function stripWebp(input: Uint8Array): Uint8Array {
	const sauber = ohneMetadaten(input, 'webp');
	if (!sauber) throw new WebpError('Kein oder beschädigtes WebP.');
	return sauber;
}
