/** Werte für die Startklar-Prüfung sammeln (Bewertung: src/lib/startklar.ts) */
import { and, eq, ne, sql } from 'drizzle-orm';
import { bewerteStartklar } from '../startklar.ts';
import { getEntraConfig } from './auth/entra.ts';
import { lastSync } from './auth/entra-sync.ts';
import { db } from './db/index.ts';
import { locations, news, persons, roleAssignments, tenants, units } from './db/schema.ts';
import { mailConfigured } from './mail.ts';
import { pushStatus } from './push.ts';
import { backupStatus, migrationStatus } from './system.ts';
import { teamsStatus } from './teams.ts';
import { teamsAppIdAusEnv, teamsSettings } from './teams-config.ts';

export async function startklar(erkannteAdresse: string | null) {
	const [entra, abgleich, mail, sicherung, push, teams, teamsLetzte, migrationen] =
		await Promise.all([
			getEntraConfig(),
			lastSync(),
			mailConfigured(),
			backupStatus(),
			pushStatus(),
			teamsSettings(),
			teamsStatus(),
			migrationStatus()
		]);
	const [admins] = await db
		.select({ n: sql<number>`count(distinct ${persons.id})::int` })
		.from(roleAssignments)
		.innerJoin(persons, eq(persons.id, roleAssignments.personId))
		.where(
			and(
				eq(roleAssignments.role, 'system_admin'),
				eq(persons.authSource, 'local'),
				eq(persons.status, 'active')
			)
		);
	const [haupt] = await db
		.select({ datenschutz: tenants.privacyUrl, impressum: tenants.imprintUrl })
		.from(tenants)
		.where(eq(tenants.isMain, true));
	return bewerteStartklar({
		origin: process.env.ORIGIN?.trim() || null,
		addressHeader: process.env.ADDRESS_HEADER?.trim() || null,
		erkannteAdresse,
		entra: Boolean(entra),
		abgleich: abgleich ? { ok: abgleich.ok, zeit: abgleich.zeit } : null,
		lokaleSystemAdmins: admins?.n ?? 0,
		mail,
		sicherung: { eingerichtet: Boolean(sicherung), befunde: sicherung?.befunde ?? [] },
		push: push.keys,
		rechtliches: { datenschutz: Boolean(haupt?.datenschutz), impressum: Boolean(haupt?.impressum) },
		teams: {
			aktiv: teams.aktiv,
			appId: teams.appId,
			appIdFest: teamsAppIdAusEnv() !== null,
			letzte: teamsLetzte ? { ok: teamsLetzte.ok, meldung: teamsLetzte.meldung } : null
		},
		migrationen
	});
}

/** Stand der Inhalte für die geführte Einrichtung (nur Anzahlen) */
export async function inhalteStand() {
	const n = sql<number>`count(*)::int`;
	const [[a], [s], [m], [b]] = await Promise.all([
		db.select({ n }).from(units).where(ne(units.type, 'hub')),
		db.select({ n }).from(locations),
		db.select({ n }).from(tenants),
		db.select({ n }).from(news)
	]);
	return {
		abteilungen: a?.n ?? 0,
		standorte: s?.n ?? 0,
		mandanten: m?.n ?? 0,
		neuigkeiten: b?.n ?? 0
	};
}
