/**
 * Verzögerung nach Fehlversuchen (Kap. 4.2): ab 5 Fehlversuchen wachsende
 * Wartezeit (2, 4, 8 … Sekunden, höchstens 15 Minuten), keine dauerhafte Sperre.
 */
export const FREE_ATTEMPTS = 5;
const MAX_WAIT_MS = 15 * 60 * 1000;

export function requiredWaitMs(failedAttempts: number): number {
	if (failedAttempts < FREE_ATTEMPTS) return 0;
	const exp = failedAttempts - FREE_ATTEMPTS + 1;
	return Math.min(2 ** exp * 1000, MAX_WAIT_MS);
}

/** Restliche Wartezeit in ms; 0 = darf versuchen. */
export function remainingWaitMs(
	failedAttempts: number,
	lastFailedAt: Date | null,
	now = Date.now()
): number {
	if (!lastFailedAt) return 0;
	return Math.max(0, lastFailedAt.getTime() + requiredWaitMs(failedAttempts) - now);
}

/**
 * Fehlversuche für Adressen ohne Eintrag in local_credentials, nur im Speicher.
 * Es gelten dieselben Stufen, damit die Anmeldung für jede Eingabe gleich abläuft.
 */
const MAX_ADRESSEN = 20_000;
const ohneKonto = new Map<string, { anzahl: number; zuletzt: Date }>();

/** Zählt einen Versuch und gibt 0 zurück; bei laufender Wartezeit deren Rest in ms. */
export function versuchOhneKonto(adresse: string, jetzt = Date.now()): number {
	const bisher = ohneKonto.get(adresse);
	const warten = bisher ? remainingWaitMs(bisher.anzahl, bisher.zuletzt, jetzt) : 0;
	if (warten > 0) return warten;
	// Neu einfügen, damit der älteste Eintrag vorne steht
	ohneKonto.delete(adresse);
	ohneKonto.set(adresse, { anzahl: (bisher?.anzahl ?? 0) + 1, zuletzt: new Date(jetzt) });
	if (ohneKonto.size > MAX_ADRESSEN) ohneKonto.delete(ohneKonto.keys().next().value as string);
	return 0;
}
