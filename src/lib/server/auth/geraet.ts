/**
 * Bekannte Geräte (Kap. 4.2): Nach einer vollständigen Anmeldung merkt sich der Browser
 * ein signiertes Merkmal. Falsche Passwörter von unbekannten Geräten zählen getrennt,
 * damit Fremde niemanden über die Wartezeit aussperren. Das Merkmal ersetzt weder
 * Passwort noch zweiten Faktor. Es hängt am Passwort: Nach einer Änderung gilt es nicht mehr.
 */
import { timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { signieren } from '../crypto.ts';
import { db } from '../db/index.ts';
import { localCredentials } from '../db/schema.ts';

export const GERAET_COOKIE = '__Host-intranet-geraet';
const GUELTIG_S = 180 * 24 * 60 * 60;
/** Gemeinsam genutzte Geräte: so viele Konten merkt sich ein Browser */
const MAX_KONTEN = 5;

const jetztS = () => Math.floor(Date.now() / 1000);

/** Einträge „<Zeit>.<Signatur>“, neueste zuerst; ohne Hinweis darauf, zu wem sie gehören */
function eintraege(cookies: Cookies): string[] {
	const wert = cookies.get(GERAET_COOKIE);
	return wert ? wert.split('~', MAX_KONTEN) : [];
}

function merkmal(personId: string, passwortHash: string, zeit: number): string {
	return `${zeit}.${signieren('geraet', `${personId}:${passwortHash}:${zeit}`)}`;
}

function frisch(eintrag: string): number | null {
	const zeit = /^(\d{1,12})\.[\w-]{43}$/.exec(eintrag)?.[1];
	if (!zeit) return null;
	const alter = jetztS() - Number(zeit);
	return alter >= 0 && alter < GUELTIG_S ? Number(zeit) : null;
}

function passt(eintrag: string, personId: string, passwortHash: string): boolean {
	const zeit = frisch(eintrag);
	if (zeit === null) return false;
	const ist = Buffer.from(eintrag);
	const soll = Buffer.from(merkmal(personId, passwortHash, zeit));
	return ist.length === soll.length && timingSafeEqual(ist, soll);
}

/** Hat sich diese Person mit dem aktuellen Passwort schon einmal an diesem Gerät angemeldet? */
export function geraetBekannt(cookies: Cookies, personId: string, passwortHash: string): boolean {
	try {
		return eintraege(cookies).some((e) => passt(e, personId, passwortHash));
	} catch (err) {
		// Das Merkmal ist nur eine Hilfe: Ohne Schlüssel gilt das Gerät als unbekannt
		console.error('Bekanntes Gerät nicht prüfbar:', err);
		return false;
	}
}

/**
 * Nach einer Anmeldung, einem Link aus dem Postfach oder einer Passwortänderung.
 * true, wenn das Gerät schon bekannt war.
 */
export async function geraetMerken(cookies: Cookies, personId: string): Promise<boolean> {
	const [c] = await db
		.select({ hash: localCredentials.passwordHash })
		.from(localCredentials)
		.where(eq(localCredentials.personId, personId));
	const hash = c?.hash;
	if (!hash) return false;
	let wert: string;
	let bekannt: boolean;
	try {
		bekannt = eintraege(cookies).some((e) => passt(e, personId, hash));
		const andere = eintraege(cookies).filter(
			(e) => frisch(e) !== null && !passt(e, personId, hash)
		);
		wert = [merkmal(personId, hash, jetztS()), ...andere].slice(0, MAX_KONTEN).join('~');
	} catch (err) {
		// Die Anmeldung selbst ist hier schon abgeschlossen
		console.error('Gerät nicht gemerkt:', err);
		return false;
	}
	cookies.set(GERAET_COOKIE, wert, {
		path: '/',
		httpOnly: true,
		secure: true,
		sameSite: 'strict',
		maxAge: GUELTIG_S
	});
	return bekannt;
}
