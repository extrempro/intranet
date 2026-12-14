/**
 * Zustand für Überwachung und Alarm (Kap. 14.2): bewertet den Betrieb in
 * wenigen Prüfungen. Gesammelt wird in src/lib/server/zustand.ts, abgefragt
 * über /status (Monitor, z. B. Zabbix) und den Alarm in der Anwendung.
 *
 * Der Aufbau der Antwort ist eine Schnittstelle: Felder nur ergänzen, nie
 * umbenennen oder entfernen; sonst SCHEMA erhöhen und die Zabbix-Vorlage
 * (docs/zabbix/intranet.yaml) anpassen.
 */
import type { Befund } from './system-status.ts';

export const SCHEMA = 1;
/** Unter diesem freien Anteil (Prozent) ist der Speicher ein Fehler. */
export const MIN_FREI_PROZENT = 10;

export type ZStufe = 'ok' | 'warnung' | 'fehler' | 'aus';

export interface ZPruefung {
	stufe: ZStufe;
	text: string;
	/** Zahl zur Prüfung, z. B. Stunden seit der letzten Sicherung oder freie Prozent */
	wert: number | null;
}

export const PRUEFUNGEN = [
	'datenbank',
	'migrationen',
	'sicherung',
	'speicher_dateien',
	'speicher_sicherung',
	'abgleich',
	'aufgaben'
] as const;
export type ZName = (typeof PRUEFUNGEN)[number];

export const TITEL: Record<ZName, string> = {
	datenbank: 'Datenbank',
	migrationen: 'Migrationen',
	sicherung: 'Sicherung',
	speicher_dateien: 'Speicher der Dateien',
	speicher_sicherung: 'Speicher der Sicherungen',
	abgleich: 'Abgleich mit Entra',
	aufgaben: 'Hintergrundaufgaben'
};

export interface Speicher {
	frei: number;
	gesamt: number;
}

export interface ZEingaben {
	datenbank: boolean;
	migrationen: { vorhanden: number | null; eingespielt: number | null } | null;
	/** null = keine Sicherung eingerichtet (BACKUP_DIR fehlt) */
	sicherung: { befunde: Befund[]; erfolgEpoch: number | null; speicher: Speicher | null } | null;
	speicherDateien: Speicher | null;
	abgleich: { eingerichtet: boolean; ok: boolean | null };
	aufgaben: { name: string; ok: boolean; fehler?: string }[];
}

export interface Zustand {
	schema: number;
	version: string;
	zeit: string;
	gesamt: Exclude<ZStufe, 'aus'>;
	pruefungen: Record<ZName, ZPruefung>;
}

const p = (stufe: ZStufe, text: string, wert: number | null = null): ZPruefung => ({
	stufe,
	text,
	wert
});

function prozentFrei(s: Speicher | null): number | null {
	if (!s || s.gesamt <= 0) return null;
	return Math.floor((s.frei / s.gesamt) * 1000) / 10;
}

function speicher(s: Speicher | null, fehlt: string): ZPruefung {
	const frei = prozentFrei(s);
	if (frei === null) return p('aus', fehlt);
	return frei < MIN_FREI_PROZENT
		? p('fehler', `Nur noch ${frei.toLocaleString('de-DE')} % frei.`, frei)
		: p('ok', `${frei.toLocaleString('de-DE')} % frei.`, frei);
}

export function bewerteZustand(e: ZEingaben, version: string, jetzt = Date.now()): Zustand {
	const unbekannt = p('fehler', 'Unbekannt, weil die Datenbank nicht erreichbar ist.');
	const m = e.migrationen;
	const migrationen: ZPruefung = !e.datenbank
		? unbekannt
		: !m || m.vorhanden === null || m.eingespielt === null
			? p('warnung', 'Stand der Migrationen nicht lesbar.')
			: m.eingespielt < m.vorhanden
				? p(
						'fehler',
						`${m.vorhanden - m.eingespielt} Migrationen fehlen.`,
						m.vorhanden - m.eingespielt
					)
				: p('ok', 'Alle Migrationen eingespielt.', 0);

	let sicherung: ZPruefung;
	if (!e.sicherung) sicherung = p('warnung', 'Keine Sicherung eingerichtet.');
	else {
		const alter =
			e.sicherung.erfolgEpoch === null
				? null
				: Math.max(0, Math.floor((jetzt / 1000 - e.sicherung.erfolgEpoch) / 360) / 10);
		const fehler = e.sicherung.befunde.filter((b) => b.stufe === 'fehler');
		const warnungen = e.sicherung.befunde.filter((b) => b.stufe === 'warnung');
		sicherung = fehler.length
			? p('fehler', fehler.map((b) => b.text).join(' '), alter)
			: warnungen.length
				? p('warnung', warnungen.map((b) => b.text).join(' '), alter)
				: p('ok', 'Letzte Sicherung und Wiederherstellungstest in Ordnung.', alter);
	}

	const abgleich: ZPruefung = !e.abgleich.eingerichtet
		? p('aus', 'Entra ist nicht eingerichtet.')
		: !e.datenbank
			? unbekannt
			: e.abgleich.ok === false
				? p('warnung', 'Der letzte Abgleich ist fehlgeschlagen.')
				: e.abgleich.ok === null
					? p('ok', 'Noch kein Abgleich gelaufen.')
					: p('ok', 'Letzter Abgleich erfolgreich.');

	const kaputt = e.aufgaben.filter((a) => !a.ok);
	const aufgaben: ZPruefung = kaputt.length
		? p('warnung', `Fehlgeschlagen: ${kaputt.map((a) => a.name).join(', ')}.`, kaputt.length)
		: p('ok', 'Keine Fehler.', 0);

	const pruefungen: Record<ZName, ZPruefung> = {
		datenbank: e.datenbank ? p('ok', 'Erreichbar.') : p('fehler', 'Nicht erreichbar.'),
		migrationen,
		sicherung,
		speicher_dateien: speicher(e.speicherDateien, 'Speicher der Dateien nicht lesbar.'),
		speicher_sicherung: e.sicherung
			? speicher(e.sicherung.speicher, 'Speicher der Sicherungen nicht lesbar.')
			: p('aus', 'Keine Sicherung eingerichtet.'),
		abgleich,
		aufgaben
	};
	const stufen = Object.values(pruefungen).map((x) => x.stufe);
	return {
		schema: SCHEMA,
		version,
		zeit: new Date(jetzt).toISOString(),
		gesamt: stufen.includes('fehler') ? 'fehler' : stufen.includes('warnung') ? 'warnung' : 'ok',
		pruefungen
	};
}

export interface Wechsel {
	name: ZName;
	vorher: ZStufe;
	jetzt: ZPruefung;
}

const schlecht = (s: ZStufe | undefined) => s === 'fehler' || s === 'warnung';

/**
 * Was sich seit dem letzten Lauf geändert hat: neue oder geänderte Probleme
 * (Alarm) und behobene Probleme (Entwarnung). Unbekannte Vorstände gelten als ok.
 */
export function wechsel(vorher: Partial<Record<ZName, ZStufe>>, z: Zustand): Wechsel[] {
	const out: Wechsel[] = [];
	for (const name of PRUEFUNGEN) {
		const alt = vorher[name] ?? 'ok';
		const neu = z.pruefungen[name];
		if (alt === neu.stufe) continue;
		if (schlecht(neu.stufe) || schlecht(alt)) out.push({ name, vorher: alt, jetzt: neu });
	}
	return out;
}

export function stand(z: Zustand): Record<ZName, ZStufe> {
	return Object.fromEntries(PRUEFUNGEN.map((n) => [n, z.pruefungen[n].stufe])) as Record<
		ZName,
		ZStufe
	>;
}

/** Eine Zeile für Glocke und Mail */
export function meldung(w: Wechsel): string {
	const t = TITEL[w.name];
	if (!schlecht(w.jetzt.stufe)) return `Entwarnung: ${t} wieder in Ordnung.`;
	return `${w.jetzt.stufe === 'fehler' ? 'Fehler' : 'Warnung'}: ${t}. ${w.jetzt.text}`;
}
