/** Werte für die Überwachung sammeln (Bewertung: src/lib/zustand.ts). */
import { resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import { bewerteZustand, type Zustand } from '../zustand.ts';
import { getEntraConfig } from './auth/entra.ts';
import { lastSync } from './auth/entra-sync.ts';
import { db } from './db/index.ts';
import { jobState } from './jobs.ts';
import { appVersion, backupStatus, freeSpace, migrationStatus } from './system.ts';

/** Einzelne Quelle fehlgeschlagen: als „nicht lesbar“ werten, nicht die ganze Abfrage abbrechen */
async function sicher<T>(fn: () => Promise<T>, ersatz: T): Promise<T> {
	try {
		return await fn();
	} catch {
		return ersatz;
	}
}

const AUFGABEN: [string, string][] = [
	['aufraeumen', 'Aufräumen'],
	['benachrichtigungen', 'Benachrichtigungen und E-Mail']
];

export async function zustand(jetzt = Date.now()): Promise<Zustand> {
	const datenbank = await sicher(async () => {
		await db.execute(sql`select 1`);
		return true;
	}, false);
	const [migrationen, sicherung, speicherDateien, entra, abgleich, version] = await Promise.all([
		datenbank ? sicher(migrationStatus, null) : Promise.resolve(null),
		sicher(backupStatus, null),
		freeSpace(resolve(process.env.FILES_DIR ?? 'data/files')),
		sicher(async () => Boolean(await getEntraConfig()), false),
		datenbank ? sicher(lastSync, null) : Promise.resolve(null),
		appVersion()
	]);
	return bewerteZustand(
		{
			datenbank,
			migrationen,
			sicherung: sicherung
				? {
						befunde: sicherung.befunde,
						erfolgEpoch: sicherung.sicherung?.erfolg_epoch || null,
						speicher: sicherung.speicher
					}
				: null,
			speicherDateien,
			abgleich: { eingerichtet: entra, ok: abgleich ? abgleich.ok : null },
			aufgaben: AUFGABEN.flatMap(([id, name]) => {
				const s = jobState(id);
				return s ? [{ name, ok: s.ok }] : [];
			})
		},
		version,
		jetzt
	);
}
