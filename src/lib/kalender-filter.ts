/** Kalender: Filter „Quelle“ (steht in der Adresse) – Ziel nach dem Speichern. */
export const QUELLEN = ['einheit', 'hub'] as const;

/**
 * Baut die Adresse des Kalenders nach „Übernehmen“: die bisherigen Suchparameter
 * bleiben, nur die Quelle wird ersetzt. Keine oder alle Quellen heißt: ohne Angabe.
 * Übernommen werden nur bekannte Parameter (kein offener Redirect, keine fremden Werte).
 */
export function filterZiel(zurueck: string, gewaehlt: string[]): string {
	const alt = new URLSearchParams(zurueck.startsWith('?') ? zurueck : '');
	const neu = new URLSearchParams();
	for (const k of ['ansicht', 'monat', 'tag', 'q']) {
		const v = alt.get(k);
		if (v) neu.set(k, v.slice(0, 100));
	}
	const quellen = QUELLEN.filter((q) => gewaehlt.includes(q));
	if (quellen.length && quellen.length < QUELLEN.length)
		for (const q of quellen) neu.append('quelle', q);
	const qs = neu.toString();
	return qs ? `/kalender?${qs}` : '/kalender';
}
