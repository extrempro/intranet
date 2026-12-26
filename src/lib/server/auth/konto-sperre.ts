import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { localCredentials, pendingLogins } from '../db/schema.ts';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Alles, was Passwort, zweiten Faktor oder den Abschluss einer Anmeldung ändert, sperrt
 * zuerst die Zeile in local_credentials und prüft dann, ob seine Grundlage noch gilt.
 * So kann eine gleichzeitige Anfrage das Zurücksetzen nicht überholen, und die gleiche
 * Reihenfolge der Sperren verhindert Verklemmungen. null = keine Zugangsdaten.
 */
export async function kontoSperren(tx: Tx, personId: string) {
	const [stand] = await tx
		.select({ passwordHash: localCredentials.passwordHash })
		.from(localCredentials)
		.where(eq(localCredentials.personId, personId))
		.for('update');
	return stand ?? null;
}

/** Sperrt das Konto; true, wenn die halbfertige Anmeldung noch besteht */
export async function anmeldungBesteht(
	tx: Tx,
	pending: { id: string; personId: string }
): Promise<boolean> {
	if (!(await kontoSperren(tx, pending.personId))) return false;
	const [p] = await tx
		.select({ id: pendingLogins.id })
		.from(pendingLogins)
		.where(and(eq(pendingLogins.id, pending.id), eq(pendingLogins.personId, pending.personId)));
	return Boolean(p);
}
