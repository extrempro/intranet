/**
 * Fehlversuche lokaler Konten (Kap. 4.2) in drei getrennten Zählern, damit niemand
 * eine andere Person aussperrt:
 * - „adresse“: Passwort an einem unbekannten Gerät. Das kann jeder versuchen, deshalb zählt
 *   jede eingegebene Adresse gleich, ob es dazu ein Konto gibt oder nicht.
 * - „geraet“: Passwort an einem bekannten Gerät.
 * - „person“: zweiter Faktor, Bestätigung und Passwort im Konto; setzt das Passwort oder
 *   eine Sitzung voraus.
 */
import { eq, isNull, lt, or, sql, type SQL } from 'drizzle-orm';
import { sha256Hex, signieren } from '../crypto.ts';
import { db } from '../db/index.ts';
import { anmeldeversuche, localCredentials, persons } from '../db/schema.ts';
import type { Tx } from './konto-sperre.ts';
import { gueltigeVersuche, remainingWaitMs, RUHE_MS } from './throttle.ts';

export type Zaehler =
	{ art: 'adresse'; schluessel: string } | { art: 'geraet' | 'person'; personId: string };

export type Versuch = {
	zaehler: Zaehler;
	/** Rest der Wartezeit in ms; 0 = gezählt, darf geprüft werden */
	warten: number;
	anzahl: number;
	zeit: Date;
	vorher: Date | null;
};

type Stand = { anzahl: number; zuletzt: Date | null };

const SPALTEN = {
	geraet: {
		anzahl: localCredentials.geraetFehlversuche,
		zuletzt: localCredentials.geraetFehlversuchAm
	},
	person: { anzahl: localCredentials.failedAttempts, zuletzt: localCredentials.lastFailedAt }
};

/** Schlüssel zur klein geschriebenen Adresse; die Adresse selbst wird nicht gespeichert */
export function adressSchluessel(adresseKlein: string): string {
	try {
		return signieren('anmeldeversuch', adresseKlein);
	} catch {
		// Ohne ENCRYPTION_KEY (nur Entwicklung) bleibt die Begrenzung bestehen
		return sha256Hex(`anmeldeversuch:${adresseKlein}`);
	}
}

/** Sperrt den Zähler bis zum Ende der Transaktion; null, wenn das Konto fehlt */
async function sperrenUndLesen(tx: Tx, z: Zaehler): Promise<Stand | null> {
	if (z.art === 'adresse') {
		const [stand] = await tx
			.insert(anmeldeversuche)
			.values({ schluessel: z.schluessel })
			// Unverändert schreiben: sperrt eine vorhandene Zeile und gibt sie zurück
			.onConflictDoUpdate({
				target: anmeldeversuche.schluessel,
				set: { anzahl: sql`${anmeldeversuche.anzahl}` }
			})
			.returning({ anzahl: anmeldeversuche.anzahl, zuletzt: anmeldeversuche.zuletzt });
		return stand;
	}
	const [stand] = await tx
		.select(SPALTEN[z.art])
		.from(localCredentials)
		.where(eq(localCredentials.personId, z.personId))
		.for('update');
	return stand ?? null;
}

async function schreiben(
	tx: Tx | typeof db,
	z: Zaehler,
	anzahl: number | SQL,
	zuletzt: Date | SQL
) {
	if (z.art === 'adresse')
		await tx
			.update(anmeldeversuche)
			.set({ anzahl, zuletzt })
			.where(eq(anmeldeversuche.schluessel, z.schluessel));
	else
		await tx
			.update(localCredentials)
			.set(
				z.art === 'geraet'
					? { geraetFehlversuche: anzahl, geraetFehlversuchAm: zuletzt }
					: { failedAttempts: anzahl, lastFailedAt: zuletzt }
			)
			.where(eq(localCredentials.personId, z.personId));
}

/**
 * Zählt einen Versuch schon vor der Prüfung (Passwort oder Code) und sperrt dabei
 * die Zeile, damit gleichzeitige Anfragen nacheinander zählen. Bei laufender
 * Wartezeit (warten > 0) wird nichts gezählt.
 */
export async function versuchZaehlen(zaehler: Zaehler): Promise<Versuch | null> {
	return db.transaction(async (tx) => {
		const stand = await sperrenUndLesen(tx, zaehler);
		// Konto wurde gerade entfernt
		if (!stand) return null;
		const zeit = new Date();
		const vorher = stand.zuletzt;
		const warten = remainingWaitMs(stand.anzahl, vorher, zeit.getTime());
		if (warten > 0) return { zaehler, warten, anzahl: stand.anzahl, zeit, vorher };
		const anzahl = gueltigeVersuche(stand.anzahl, vorher, zeit.getTime()) + 1;
		await schreiben(tx, zaehler, anzahl, zeit);
		return { zaehler, warten: 0, anzahl, zeit, vorher };
	});
}

/** Passwort richtig: Der Versuch zählt nicht; frühere Fehlversuche bleiben bis zum zweiten Faktor. */
export async function versuchZuruecknehmen(v: Versuch) {
	const zeit = v.zeit.toISOString();
	const vorher = v.vorher?.toISOString() ?? null;
	const spalte = v.zaehler.art === 'adresse' ? anmeldeversuche : SPALTEN[v.zaehler.art];
	await schreiben(
		db,
		v.zaehler,
		sql`greatest(${spalte.anzahl} - 1, 0)`,
		// Nur zurücksetzen, wenn seither kein anderer Versuch dazukam
		sql`case when ${spalte.zuletzt} = ${zeit}::timestamptz and ${spalte.anzahl} = ${v.anzahl} then ${vorher}::timestamptz else ${spalte.zuletzt} end`
	);
}

/** Restliche Wartezeit des Zählers „person“ in Sekunden, ohne zu zählen */
export async function wartezeitPerson(personId: string): Promise<number> {
	const [c] = await db
		.select(SPALTEN.person)
		.from(localCredentials)
		.where(eq(localCredentials.personId, personId));
	return c ? Math.ceil(remainingWaitMs(c.anzahl, c.zuletzt) / 1000) : 0;
}

/** Zähler im Konto leeren: nach dem zweiten Faktor, einem Passkey oder einem Link aus dem Postfach */
export async function fehlversucheLoeschen(personId: string, tx: Tx | typeof db = db) {
	await tx
		.update(localCredentials)
		.set({
			failedAttempts: 0,
			lastFailedAt: null,
			geraetFehlversuche: 0,
			geraetFehlversuchAm: null
		})
		.where(eq(localCredentials.personId, personId));
}

/** Schlüssel zur Adresse der Person; null, wenn es sie nicht gibt */
export async function schluesselZurPerson(personId: string, tx: Tx | typeof db = db) {
	const [p] = await tx
		.select({ klein: sql<string>`lower(${persons.email})` })
		.from(persons)
		.where(eq(persons.id, personId));
	return p ? adressSchluessel(p.klein) : null;
}

/**
 * Zähler der Adresse leeren: nur nach einem Link aus dem Postfach oder einer Anmeldung an
 * einem unbekannten Gerät. Sonst wäre von außen zu sehen, wann die Person das Intranet benutzt.
 */
export async function adresseFreigeben(personId: string, tx: Tx | typeof db = db) {
	const schluessel = await schluesselZurPerson(personId, tx);
	if (schluessel)
		await tx.delete(anmeldeversuche).where(eq(anmeldeversuche.schluessel, schluessel));
}

/** Aufräumen: Nach einem Tag Ruhe zählt ein Eintrag nicht mehr */
export async function alteVersucheLoeschen(jetzt = Date.now()) {
	await db
		.delete(anmeldeversuche)
		.where(
			or(isNull(anmeldeversuche.zuletzt), lt(anmeldeversuche.zuletzt, new Date(jetzt - RUHE_MS)))
		);
}
