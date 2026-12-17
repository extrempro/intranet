/**
 * Geführte Einrichtung (Verwaltung → System → Einrichtung): macht aus der
 * Startklar-Prüfung und dem Stand der Inhalte eine feste Folge von Schritten.
 * Reine Bewertung ohne Ein-/Ausgabe, damit testbar.
 */
import type { Pruefpunkt, Stufe } from './startklar.ts';

export interface Schritt {
	id: string;
	titel: string;
	stufe: Stufe;
	text: string;
	/** Was hier zu tun ist, in einem Satz */
	aufgabe?: string;
	link?: string;
	linkText?: string;
}

export interface Inhalte {
	abteilungen: number;
	standorte: number;
	mandanten: number;
	neuigkeiten: number;
}

/** Reihenfolge wie in docs/inbetriebnahme.md, „Erster Start“ */
const REIHENFOLGE = ['origin', 'proxy', 'datenbank', 'notfall', 'entra', 'mail', 'rechtliches'];

/** Nur zeigen, wenn dort etwas zu tun ist (sonst wird die Folge unnötig lang) */
const NUR_BEI_BEFUND = new Set(['push', 'teams', 'datenbank']);

const AUFGABE: Record<string, string> = {
	origin: 'ORIGIN in der .env auf die öffentliche Adresse mit https:// setzen und neu starten.',
	proxy:
		'ADDRESS_HEADER und XFF_DEPTH in der .env setzen, bis hier die Adresse deines Geräts steht.',
	notfall: 'Ein lokales Konto mit der Rolle System-Admin behalten und im Passwortmanager ablegen.',
	entra:
		'Werte der App-Registrierung prüfen, „Verbindung prüfen“ und danach „Jetzt abgleichen“ wählen.',
	mail: 'Postausgang eintragen und „Test-E-Mail an mich“ senden.',
	rechtliches: 'Beim Hauptmandanten die Links zu Datenschutz und Impressum eintragen.',
	sicherung:
		'Den Dienst backup mit BACKUP_AGE_RECIPIENTS einrichten. Läuft er schon, zeigt sein Log die Ursache (docker compose logs backup).'
};

export function einrichtungsSchritte(punkte: Pruefpunkt[], inhalte: Inhalte): Schritt[] {
	const rang = (id: string) => {
		const i = REIHENFOLGE.indexOf(id);
		return i === -1 ? REIHENFOLGE.length : i;
	};
	const technik: Schritt[] = punkte
		.filter((p) => !NUR_BEI_BEFUND.has(p.id) || p.stufe === 'fehler' || p.stufe === 'warnung')
		.sort((a, b) => rang(a.id) - rang(b.id))
		.map((p) => ({
			...p,
			aufgabe: p.stufe === 'ok' ? undefined : AUFGABE[p.id],
			linkText: p.link ? 'Einstellen' : undefined
		}));
	const inhalt = (
		id: string,
		titel: string,
		n: number,
		leer: string,
		voll: string,
		link: string,
		linkText: string
	): Schritt => ({
		id,
		titel,
		stufe: n > 0 ? 'ok' : 'warnung',
		text: n > 0 ? voll : leer,
		aufgabe: n > 0 ? undefined : leer,
		link,
		linkText
	});
	return [
		...technik,
		inhalt(
			'abteilungen',
			'Erste Abteilung',
			inhalte.abteilungen,
			'Lege mindestens eine Abteilung an. Ohne Abteilung kann niemand Neuigkeiten oder Termine schreiben.',
			inhalte.abteilungen === 1
				? '1 Abteilung angelegt.'
				: `${inhalte.abteilungen} Abteilungen angelegt.`,
			'/verwaltung/abteilungen',
			'Abteilungen öffnen'
		),
		inhalt(
			'standorte',
			'Erster Standort',
			inhalte.standorte,
			'Lege einen Standort an, damit Speiseplan und Kontaktdaten einen Ort haben.',
			inhalte.standorte === 1 ? '1 Standort angelegt.' : `${inhalte.standorte} Standorte angelegt.`,
			'/verwaltung/standorte',
			'Standorte öffnen'
		),
		{
			id: 'mandanten',
			titel: 'Weitere Mandanten',
			stufe: 'info',
			text:
				inhalte.mandanten > 1
					? `${inhalte.mandanten} Mandanten angelegt.`
					: 'Bisher gibt es nur den Hauptmandanten. Weitere legst du an, wenn mehrere Häuser das Intranet teilen.',
			link: '/verwaltung/mandanten',
			linkText: 'Mandanten öffnen'
		},
		inhalt(
			'neuigkeiten',
			'Erste Neuigkeit',
			inhalte.neuigkeiten,
			'Schreibe einen ersten Beitrag, damit die Startseite zum Start nicht leer ist.',
			'Es gibt schon Beiträge.',
			'/neuigkeiten/neu',
			'Beitrag schreiben'
		)
	];
}

/** Erster Schritt, an dem noch etwas zu tun ist (sonst der letzte) */
export function naechsterOffener(schritte: Schritt[]): number {
	const i = schritte.findIndex((s) => s.stufe === 'fehler' || s.stufe === 'warnung');
	return i === -1 ? schritte.length - 1 : i;
}

export function fortschritt(schritte: Schritt[]) {
	const offen = schritte.filter((s) => s.stufe === 'fehler' || s.stufe === 'warnung').length;
	return { gesamt: schritte.length, erledigt: schritte.length - offen, offen };
}
