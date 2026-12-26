import type { Cookies } from '@sveltejs/kit';
import { audit } from '../audit.ts';
import { and, eq, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { passkeys, pendingLogins } from '../db/schema.ts';
import { anmeldungBesteht, kontoSperren } from './konto-sperre.ts';
import { adresseFreigeben } from './fehlversuche.ts';
import { geraetMerken } from './geraet.ts';
import { activatePerson, pendingCookieLoeschen, personBasics, type Pending } from './local.ts';
import { createSession, setSessionCookie } from './session.ts';

/**
 * Schließt eine lokale Anmeldung ab und gibt das Rücksprungziel zurück. null, wenn die
 * halbfertige Anmeldung nicht mehr besteht (abgeschlossen oder Konto zurückgesetzt).
 */
export async function completeLocalLogin(
	cookies: Cookies,
	pending: Pending,
	meta: { userAgent: string | null; ip: string; method: 'totp' | 'passkey' | 'recovery' | 'setup' }
): Promise<string | null> {
	const session = await db.transaction(async (tx) => {
		if (!(await anmeldungBesteht(tx, pending))) return null;
		// Weitere offene Einrichtungen enden mit: Sonst käme später noch ein zweiter Faktor dazu
		await tx
			.delete(pendingLogins)
			.where(
				and(
					eq(pendingLogins.personId, pending.personId),
					or(eq(pendingLogins.id, pending.id), eq(pendingLogins.purpose, 'setup'))
				)
			);
		return createSession(pending.personId, 'local', meta, tx);
	});
	pendingCookieLoeschen(cookies);
	if (!session) return null;
	await activatePerson(pending.personId);
	setSessionCookie(cookies, session.token, session.expiresAt);
	if (!(await geraetMerken(cookies, pending.personId))) await adresseFreigeben(pending.personId);
	const person = await personBasics(pending.personId);
	await audit({
		category: 'security',
		action: 'login.local.success',
		actorId: pending.personId,
		tenantId: person?.tenantId,
		details: { method: meta.method },
		ip: meta.ip
	});
	return pending.ziel;
}

/** Passwortlose Anmeldung mit Passkey abschließen; false, wenn es den Passkey nicht mehr gibt. */
export async function completePasskeyLogin(
	cookies: Cookies,
	personId: string,
	passkeyId: string,
	meta: { userAgent: string | null; ip: string }
): Promise<boolean> {
	const session = await db.transaction(async (tx) => {
		if (!(await kontoSperren(tx, personId))) return null;
		const [pk] = await tx
			.select({ id: passkeys.id })
			.from(passkeys)
			.where(and(eq(passkeys.id, passkeyId), eq(passkeys.personId, personId)));
		return pk ? createSession(personId, 'local', meta, tx) : null;
	});
	if (!session) return false;
	setSessionCookie(cookies, session.token, session.expiresAt);
	if (!(await geraetMerken(cookies, personId))) await adresseFreigeben(personId);
	const person = await personBasics(personId);
	await audit({
		category: 'security',
		action: 'login.local.success',
		actorId: personId,
		tenantId: person?.tenantId,
		details: { method: 'passkey-direkt' },
		ip: meta.ip
	});
	return true;
}
