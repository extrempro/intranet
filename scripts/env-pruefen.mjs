#!/usr/bin/env node
/**
 * Prüft eine .env vor dem ersten Start: fehlende Werte, Platzhalter, zu kurze
 * Schlüssel und Zeichen, die Docker Compose oder die Datenbank-Adresse stören.
 * Liest nur die Datei, verbindet sich nirgends hin und gibt nie einen Wert aus
 * (unbekannte Namen nennt es nur als „Zeile N“). Prüft Form und offensichtliche
 * Fehler, bewertet aber nicht die Stärke von Passwörtern und Schlüsseln.
 *
 *   node scripts/env-pruefen.mjs [.env]
 *   node scripts/env-pruefen.mjs - < .env     (von der Standardeingabe, z. B. im Container)
 *
 * Ende mit 1, wenn es Fehler gibt (Hinweise allein: 0).
 */
import { closeSync, openSync, readSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * .env lesen wie Docker Compose: KEY=Wert, Anführungszeichen außen fallen weg
 * @param {string} text
 */
export function leseEnv(text) {
	/** @type {Map<string, string>} */
	const werte = new Map();
	/** @type {Map<string, string>} */
	const roh = new Map();
	/** @type {Map<string, number>} */
	const zeilen = new Map();
	let nr = 0;
	for (const zeile of text.split(/\r?\n/)) {
		nr++;
		const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(zeile);
		if (!m || zeile.trimStart().startsWith('#')) continue;
		let v = m[2].trim();
		roh.set(m[1], v);
		zeilen.set(m[1], nr);
		const q = /^(['"])(.*)\1$/.exec(v);
		if (q) v = q[2];
		werte.set(m[1], v);
	}
	return { werte, roh, zeilen };
}

/** Namen aus .env.example. Andere Namen nennt die Ausgabe nicht (dort könnte ein verrutschter Wert stehen). */
const BEKANNT =
	/^(ORIGIN|INTRANET_VERSION|APP_(PORT|BIND|DATABASE_PASSWORD)|POSTGRES_(USER|PASSWORD|DB)|DATABASE_URL|ADDRESS_HEADER|XFF_DEPTH|STATUS_TOKEN|BODY_SIZE_LIMIT|FILES_DIR|MIGRATE_ON_START|ENTRA_[A-Z_]+|TEAMS_APP_ID|SMTP_[A-Z]+|MAIL_[A-Z_]+|ENCRYPTION_KEY|INITIAL_TENANT_[A-Z_]+|PUSH_CONTACT|VIDEO_[A-Z]+|BACKUP_[A-Z_]+|RESTORE_TEST_DAYS)$/;

/** Höchstens so viel wird gelesen */
export const MAX_BYTES = 1024 * 1024;

/** Grobe Prüfung gegen offensichtlich schwache Werte (aaaa…, 0000…); bewertet keine Stärke */
const eintoenig = (/** @type {string} */ v) => new Set(v).size < 8;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * @typedef {{stufe: 'fehler' | 'hinweis', name: string, text: string}} Befund
 * @param {string} text
 * @returns {Befund[]}
 */
export function pruefeEnv(text) {
	const { werte, roh, zeilen } = leseEnv(text);
	/** @type {Befund[]} */
	const b = [];
	const fehler = (/** @type {string} */ name, /** @type {string} */ t) =>
		b.push({ stufe: 'fehler', name, text: t });
	const hinweis = (/** @type {string} */ name, /** @type {string} */ t) =>
		b.push({ stufe: 'hinweis', name, text: t });
	const w = (/** @type {string} */ k) => werte.get(k) ?? '';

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
		const name = BEKANNT.test(k) ? k : `Zeile ${zeilen.get(k)}`;
		if (v.includes('$') && !/^'.*'$/.test(v))
			fehler(
				name,
				'enthält ein $-Zeichen. Docker Compose liest das als Variable. Zeichen vermeiden oder den Wert in einfache Anführungszeichen setzen.'
			);
		if (/bitte-ein-/.test(werte.get(k) ?? ''))
			fehler(name, 'enthält noch den Platzhalter aus .env.example.');
	}

	const origin = w('ORIGIN');
	if (origin) {
		/** @type {URL | null} */
		let u = null;
		try {
			u = new URL(origin);
		} catch {
			fehler('ORIGIN', 'ist keine gültige Adresse.');
		}
		if (u) {
			if (u.protocol !== 'https:') fehler('ORIGIN', 'muss mit https:// beginnen.');
			else if (u.origin !== origin)
				fehler(
					'ORIGIN',
					'darf nur aus https://, Name und gegebenenfalls Port bestehen (kein Pfad, kein / am Ende, keine Großbuchstaben).'
				);
			if (/(^|\.)example\.(org|com|net)$/.test(u.hostname))
				fehler('ORIGIN', 'ist noch eine Beispieladresse.');
			if (u.hostname === 'localhost' || /^127\./.test(u.hostname))
				hinweis(
					'ORIGIN',
					'zeigt auf diesen Rechner. Im Betrieb gehört hier die öffentliche Adresse hin.'
				);
		}
	}
	const version = w('INTRANET_VERSION');
	if (version === 'latest')
		hinweis(
			'INTRANET_VERSION',
			'„latest“ nimmt bei jedem Neustart die neueste Version. Besser eine feste Version eintragen.'
		);
	else if (version && !/^\d+\.\d+\.\d+$/.test(version))
		fehler('INTRANET_VERSION', 'hat nicht die Form einer Version (z. B. 0.51.0).');

	for (const k of ['POSTGRES_PASSWORD', 'APP_DATABASE_PASSWORD']) {
		const v = w(k);
		if (!v || /bitte-ein-/.test(v)) continue;
		if (v.length < 24) fehler(k, 'ist kürzer als 24 Zeichen. Erzeugen: openssl rand -hex 32');
		if (/[@:/?#%\s]/.test(v))
			fehler(
				k,
				'enthält ein Zeichen, das die Datenbank-Adresse stört (@ : / ? # % oder Leerzeichen). Erzeugen: openssl rand -hex 32'
			);
	}
	for (const k of ['POSTGRES_PASSWORD', 'APP_DATABASE_PASSWORD', 'STATUS_TOKEN'])
		if (w(k).length >= 24 && eintoenig(w(k)))
			fehler(k, 'besteht aus zu wenigen verschiedenen Zeichen. Erzeugen: openssl rand -hex 32');
	if (
		w('POSTGRES_PASSWORD') &&
		w('POSTGRES_PASSWORD').toLowerCase() === w('APP_DATABASE_PASSWORD').toLowerCase()
	)
		fehler('APP_DATABASE_PASSWORD', 'muss sich von POSTGRES_PASSWORD unterscheiden.');

	const key = w('ENCRYPTION_KEY');
	if (key) {
		if (!/^[A-Za-z0-9+/]{43}=$/.test(key))
			fehler('ENCRYPTION_KEY', 'ist nicht 32 Byte in base64. Erzeugen: openssl rand -base64 32');
		else if (new Set(Buffer.from(key, 'base64')).size < 8)
			fehler(
				'ENCRYPTION_KEY',
				'besteht aus zu wenigen verschiedenen Zeichen. Erzeugen: openssl rand -base64 32'
			);
	}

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
		// „-“: Standardeingabe; so braucht der Container keinen Zugriff auf die Datei
		// Höchstens MAX_BYTES + 1 lesen, auch bei endlosen Quellen
		const fd = datei === '-' ? 0 : openSync(datei, 'r');
		const roh = Buffer.alloc(MAX_BYTES + 1);
		let n = 0;
		for (;;) {
			const gelesen = readSync(fd, roh, n, roh.length - n, null);
			if (gelesen === 0) break;
			n += gelesen;
			if (n > MAX_BYTES) {
				console.error('Die Eingabe ist größer als 1 MB. Das ist keine .env.');
				process.exit(2);
			}
		}
		if (fd !== 0) closeSync(fd);
		text = roh.subarray(0, n).toString('utf8');
	} catch {
		console.error(datei === '-' ? 'Standardeingabe nicht lesbar.' : `Datei nicht lesbar: ${datei}`);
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
