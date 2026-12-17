#!/usr/bin/env node
/**
 * Prüft eine .env vor dem ersten Start: fehlende Werte, Platzhalter, zu kurze
 * Schlüssel und Zeichen, die Docker Compose oder die Datenbank-Adresse stören.
 * Liest nur die Datei, verbindet sich nirgends hin und gibt nie einen Wert aus.
 *
 *   node scripts/env-pruefen.mjs [.env]
 *
 * Ende mit 1, wenn es Fehler gibt (Hinweise allein: 0).
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** .env lesen wie Docker Compose: KEY=Wert, Anführungszeichen außen fallen weg */
export function leseEnv(text) {
	const werte = new Map();
	const roh = new Map();
	for (const zeile of text.split(/\r?\n/)) {
		const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(zeile);
		if (!m || zeile.trimStart().startsWith('#')) continue;
		let v = m[2].trim();
		roh.set(m[1], v);
		const q = /^(['"])(.*)\1$/.exec(v);
		if (q) v = q[2];
		werte.set(m[1], v);
	}
	return { werte, roh };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** @returns {{stufe: 'fehler' | 'hinweis', name: string, text: string}[]} */
export function pruefeEnv(text) {
	const { werte, roh } = leseEnv(text);
	const b = [];
	const fehler = (name, t) => b.push({ stufe: 'fehler', name, text: t });
	const hinweis = (name, t) => b.push({ stufe: 'hinweis', name, text: t });
	const w = (k) => werte.get(k) ?? '';

	for (const k of [
		'ORIGIN',
		'INTRANET_VERSION',
		'POSTGRES_PASSWORD',
		'APP_DATABASE_PASSWORD',
		'ENCRYPTION_KEY'
	])
		if (!w(k)) fehler(k, 'fehlt oder ist leer.');

	// Docker Compose ersetzt $… in Werten; einfache Anführungszeichen verhindern das
	for (const [k, v] of roh) {
		if (v.includes('$') && !/^'.*'$/.test(v))
			fehler(
				k,
				'enthält ein $-Zeichen. Docker Compose liest das als Variable. Zeichen vermeiden oder den Wert in einfache Anführungszeichen setzen.'
			);
		if (/^bitte-/.test(werte.get(k) ?? '')) fehler(k, 'ist noch der Platzhalter aus .env.example.');
	}

	const origin = w('ORIGIN');
	if (origin) {
		if (!origin.startsWith('https://')) fehler('ORIGIN', 'muss mit https:// beginnen.');
		if (/\/$/.test(origin)) fehler('ORIGIN', 'darf nicht mit / enden.');
		if (/example\.(org|com)/.test(origin)) fehler('ORIGIN', 'ist noch die Beispieladresse.');
	}
	if (w('INTRANET_VERSION') === 'latest')
		hinweis(
			'INTRANET_VERSION',
			'„latest“ nimmt bei jedem Neustart die neueste Version. Besser eine feste Version eintragen.'
		);

	for (const k of ['POSTGRES_PASSWORD', 'APP_DATABASE_PASSWORD']) {
		const v = w(k);
		if (!v || /^bitte-/.test(v)) continue;
		if (v.length < 24) fehler(k, 'ist kürzer als 24 Zeichen. Erzeugen: openssl rand -hex 32');
		if (/[@:/?#%\s]/.test(v))
			fehler(
				k,
				'enthält ein Zeichen, das die Datenbank-Adresse stört (@ : / ? # % oder Leerzeichen). Erzeugen: openssl rand -hex 32'
			);
	}
	if (w('POSTGRES_PASSWORD') && w('POSTGRES_PASSWORD') === w('APP_DATABASE_PASSWORD'))
		fehler('APP_DATABASE_PASSWORD', 'muss sich von POSTGRES_PASSWORD unterscheiden.');

	const key = w('ENCRYPTION_KEY');
	if (key && Buffer.from(key, 'base64').length !== 32)
		fehler('ENCRYPTION_KEY', 'ist nicht 32 Byte in base64. Erzeugen: openssl rand -base64 32');

	const entra = ['ENTRA_TENANT_ID', 'ENTRA_CLIENT_ID', 'ENTRA_CLIENT_SECRET'];
	const gesetzt = entra.filter((k) => w(k));
	if (gesetzt.length === 0)
		hinweis(
			'ENTRA_*',
			'Anmeldung mit Microsoft ist nicht eingerichtet. Es gehen nur lokale Konten.'
		);
	else if (gesetzt.length < entra.length)
		fehler('ENTRA_*', `unvollständig, es fehlt: ${entra.filter((k) => !w(k)).join(', ')}.`);
	for (const k of ['ENTRA_TENANT_ID', 'ENTRA_CLIENT_ID', 'ENTRA_ACCESS_GROUP_ID', 'TEAMS_APP_ID'])
		if (w(k) && !UUID.test(w(k)))
			fehler(k, 'hat nicht die Form einer ID (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx).');
	if (gesetzt.length === entra.length && !w('ENTRA_ACCESS_GROUP_ID'))
		hinweis(
			'ENTRA_ACCESS_GROUP_ID',
			'ist leer. Prüfe, ob wirklich alle Konten des Tenants sich anmelden dürfen.'
		);

	if (!w('SMTP_HOST'))
		hinweis(
			'SMTP_HOST',
			'ist leer. Ohne E-Mail gibt es keine Einladungen und kein „Passwort vergessen“ (auch später in der Verwaltung einstellbar).'
		);
	else if (!w('MAIL_FROM')) fehler('MAIL_FROM', 'fehlt, obwohl SMTP_HOST gesetzt ist.');
	if (w('SMTP_SECURITY') && !['starttls', 'tls', 'none'].includes(w('SMTP_SECURITY')))
		fehler('SMTP_SECURITY', 'muss starttls, tls oder none sein.');

	const age = w('BACKUP_AGE_RECIPIENTS');
	if (!age) hinweis('BACKUP_AGE_RECIPIENTS', 'ist leer. Ohne Schlüssel gibt es keine Sicherung.');
	else if (age.split(/\s+/).some((a) => !/^age1[a-z0-9]{50,}$/.test(a)))
		fehler(
			'BACKUP_AGE_RECIPIENTS',
			'enthält etwas, das kein öffentlicher age-Schlüssel ist (age1…). Niemals den privaten Schlüssel eintragen.'
		);
	if (/AGE-SECRET-KEY/i.test(text))
		fehler(
			'BACKUP_AGE_RECIPIENTS',
			'Die Datei enthält einen privaten age-Schlüssel. Der gehört nur in den Passwortmanager.'
		);

	const token = w('STATUS_TOKEN');
	if (token && token.length < 32) fehler('STATUS_TOKEN', 'ist kürzer als 32 Zeichen.');
	if (w('ADDRESS_HEADER') && !w('XFF_DEPTH') && /forwarded-for/i.test(w('ADDRESS_HEADER')))
		hinweis('XFF_DEPTH', 'fehlt bei ADDRESS_HEADER=X-Forwarded-For. Ohne Angabe gilt 1 Proxy.');
	if (!w('ADDRESS_HEADER'))
		hinweis(
			'ADDRESS_HEADER',
			'ist leer. Hinter einem Reverse Proxy sieht die Anwendung dann nur dessen Adresse.'
		);
	return b;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	const datei = process.argv[2] ?? '.env';
	let text;
	try {
		text = readFileSync(datei, 'utf8');
	} catch {
		console.error(`Datei nicht lesbar: ${datei}`);
		process.exit(2);
	}
	const befunde = pruefeEnv(text);
	const f = befunde.filter((x) => x.stufe === 'fehler');
	for (const x of befunde)
		console.log(`${x.stufe === 'fehler' ? 'FEHLER ' : 'Hinweis'}  ${x.name}: ${x.text}`);
	console.log(
		befunde.length
			? `\n${f.length} Fehler, ${befunde.length - f.length} Hinweise.`
			: 'Keine Auffälligkeiten.'
	);
	process.exit(f.length ? 1 : 0);
}
