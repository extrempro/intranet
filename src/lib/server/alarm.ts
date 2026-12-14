/**
 * Alarm aus der Anwendung (Kap. 14.2): alle 5 Minuten den Zustand prüfen und
 * nur bei einer Änderung melden – Glocke der System-Admins und, falls
 * eingetragen, eine Mail an die Alarm-Adresse. Ist die Anwendung ganz weg,
 * kann sie nicht melden; dafür fragt ein Monitor /status ab.
 */
import { EMAIL } from '../mail-config.ts';
import {
	meldung,
	PRUEFUNGEN,
	stand,
	TITEL,
	wechsel,
	type Wechsel,
	type ZName,
	type ZStufe
} from '../zustand.ts';
import { escapeHtml, mailConfigured, sendMail } from './mail.ts';
import { getSetting, setSetting } from './settings.ts';
import { notifySystemAdmins } from './system.ts';
import { zustand } from './zustand.ts';

export interface AlarmEinstellung {
	/** Funktionsadresse für Alarm-Mails; leer = keine Mail */
	adresse: string | null;
}

const EINSTELLUNG = 'alarm';
const STAND = 'alarm_stand';

export async function alarmEinstellung(): Promise<AlarmEinstellung> {
	const s = await getSetting<Partial<AlarmEinstellung>>(EINSTELLUNG, {});
	return { adresse: typeof s.adresse === 'string' && s.adresse ? s.adresse : null };
}

/** Leer erlaubt; sonst eine einzelne Adresse */
export function pruefeAdresse(roh: string): { adresse: string | null } | { fehler: string } {
	const v = roh.trim();
	if (!v) return { adresse: null };
	if (v.length > 254 || !EMAIL.test(v)) return { fehler: 'Bitte eine gültige E-Mail-Adresse.' };
	return { adresse: v };
}

export async function speichereAlarm(e: AlarmEinstellung, personId: string) {
	await setSetting(EINSTELLUNG, e, personId);
}

function mailInhalt(liste: string[]) {
	const text = [
		'Meldungen zum Betrieb des Intranets:',
		'',
		...liste.map((z) => `- ${z}`),
		'',
		'Details: Verwaltung → System.'
	].join('\n');
	const html = `<p>Meldungen zum Betrieb des Intranets:</p><ul>${liste
		.map((z) => `<li>${escapeHtml(z)}</li>`)
		.join('')}</ul><p>Details: Verwaltung → System.</p>`;
	return { text, html };
}

export async function sendeAlarmMail(adresse: string, liste: string[]) {
	const fehler = liste.some((z) => z.startsWith('Fehler'));
	await sendMail({
		to: adresse,
		subject:
			liste.length === 1
				? `Intranet: ${liste[0]}`.slice(0, 150)
				: `Intranet: ${liste.length} Meldungen zum Betrieb${fehler ? ' (Fehler)' : ''}`,
		...mailInhalt(liste)
	});
}

/** Ein Lauf: Zustand bewerten, Wechsel melden, Stand merken. Gibt die Wechsel zurück. */
export async function pruefeAlarm(jetzt = Date.now()): Promise<Wechsel[]> {
	const z = await zustand(jetzt);
	// Ohne Datenbank lässt sich weder der Stand lesen noch die Glocke füllen
	if (z.pruefungen.datenbank.stufe !== 'ok') return [];
	const vorher = await getSetting<Partial<Record<ZName, ZStufe>>>(STAND, {});
	const liste = wechsel(vorher, z);
	await setSetting(STAND, stand(z), null);
	// Fehler, die bestehen bleiben: einmal am Tag in der Glocke erinnern (fester
	// Titel, damit notifySystemAdmins doppelte Meldungen in 23 Stunden auslässt)
	const neu = new Set(liste.map((w) => w.name));
	for (const name of PRUEFUNGEN)
		if (z.pruefungen[name].stufe === 'fehler' && !neu.has(name) && name !== 'abgleich')
			await notifySystemAdmins(`Fehler besteht weiter: ${TITEL[name]}. Details unter System.`);
	if (!liste.length) return liste;

	const zeilen = liste.map(meldung);
	for (const [i, w] of liste.entries()) {
		// Fehler beim Entra-Abgleich meldet der Abgleich selbst in der Glocke
		if (w.name === 'abgleich') continue;
		await notifySystemAdmins(zeilen[i]);
	}
	const { adresse } = await alarmEinstellung();
	if (adresse && (await mailConfigured())) {
		await sendeAlarmMail(adresse, zeilen).catch((err) =>
			console.error('Alarm-Mail fehlgeschlagen:', err instanceof Error ? err.message : err)
		);
	}
	return liste;
}

let timer: ReturnType<typeof setInterval> | null = null;

export function startAlarm(intervalMs = 5 * 60_000) {
	if (timer) return;
	const run = () =>
		pruefeAlarm().catch((err) =>
			console.error('Alarm-Prüfung fehlgeschlagen:', err instanceof Error ? err.message : err)
		);
	// Erster Lauf etwas verzögert, damit Aufräumen und Abgleich ihren Stand haben
	setTimeout(run, 60_000).unref();
	timer = setInterval(run, intervalMs);
	timer.unref();
}
