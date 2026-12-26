/**
 * Zweiten Faktor eines lokalen Kontos zurücksetzen (Kap. 4.2), nur für System-Admins.
 *
 * Ohne zweiten Faktor richtet die nächste Anmeldung einen neuen ein. Damit dafür das
 * bisherige Passwort allein nicht genügt, gilt es danach nicht mehr: Die Person legt
 * zuerst über „Passwort vergessen?“ ein neues fest und braucht dafür ihr Postfach.
 */
import { eq } from 'drizzle-orm';
import { audit } from '../audit.ts';
import { randomToken } from '../crypto.ts';
import { db } from '../db/index.ts';
import {
	localCredentials,
	passkeys,
	passwordResets,
	pendingLogins,
	persons,
	recoveryCodes,
	sessions
} from '../db/schema.ts';
import { escapeHtml, mailConfigured, sendMail } from '../mail.ts';
import { isSystemAdmin, type Principal } from './access.ts';
import { kontoSperren } from './konto-sperre.ts';
import { hashPassword } from './password.ts';

export class ZweiterFaktorFehler extends Error {
	/** HTTP-Status: 403 ohne Recht, sonst 400 */
	status: 400 | 403 = 400;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ladeKonto(personId: string) {
	if (!GUID.test(personId)) return null;
	const [k] = await db
		.select({
			id: persons.id,
			tenantId: persons.tenantId,
			name: persons.displayName,
			email: persons.email,
			status: persons.status,
			authSource: persons.authSource,
			passwort: localCredentials.passwordHash,
			totp: localCredentials.totpConfirmedAt
		})
		.from(persons)
		.leftJoin(localCredentials, eq(localCredentials.personId, persons.id))
		.where(eq(persons.id, personId));
	if (!k) return null;
	const [pk] = await db
		.select({ id: passkeys.id })
		.from(passkeys)
		.where(eq(passkeys.personId, personId))
		.limit(1);
	return { ...k, eingerichtet: k.totp !== null || Boolean(pk) };
}

/** Warum das Zurücksetzen nicht geht, sonst null */
async function grund(p: Principal, konto: Awaited<ReturnType<typeof ladeKonto>>) {
	if (!isSystemAdmin(p) || p.ansicht) return 'Das dürfen nur System-Admins.';
	if (!konto) return 'Person nicht gefunden.';
	if (konto.id === p.personId)
		return 'Den eigenen zweiten Faktor kannst du hier nicht zurücksetzen.';
	if (konto.authSource !== 'local') return 'Den zweiten Faktor verwaltet Microsoft.';
	if (konto.status !== 'active' || !konto.passwort)
		return 'Das geht nur bei aktiven Konten mit angenommener Einladung.';
	if (!konto.eingerichtet) return 'Es ist kein zweiter Faktor eingerichtet.';
	if (!(await mailConfigured()))
		return 'Der E-Mail-Versand ist nicht eingerichtet. Ohne ihn käme die Person nicht mehr ins Konto.';
	return null;
}

/** Für die Seite der Person: null = nichts anzeigen */
export async function zweiterFaktorStand(p: Principal, personId: string) {
	if (!isSystemAdmin(p)) return null;
	const konto = await ladeKonto(personId);
	if (konto?.authSource !== 'local') return null;
	return { eingerichtet: konto.eingerichtet, grund: await grund(p, konto) };
}

/** Setzt zurück und gibt an, ob der Hinweis per E-Mail verschickt wurde. */
export async function zweitenFaktorZuruecksetzen(
	p: Principal,
	personId: string,
	origin: string,
	ip: string
): Promise<{ name: string; mailVerschickt: boolean }> {
	const konto = await ladeKonto(personId);
	const fehler = await grund(p, konto);
	if (fehler || !konto) {
		const err = new ZweiterFaktorFehler(fehler ?? 'Person nicht gefunden.');
		if (!isSystemAdmin(p) || p.ansicht) err.status = 403;
		throw err;
	}

	// Zufälliges Passwort, das niemand kennt; leer hieße „Einladung nicht angenommen“
	const passwordHash = await hashPassword(randomToken());
	await db.transaction(async (tx) => {
		await kontoSperren(tx, personId);
		await tx
			.update(localCredentials)
			.set({
				passwordHash,
				passwordChangedAt: new Date(),
				totpSecretEnc: null,
				totpConfirmedAt: null,
				totpLastStep: null
			})
			.where(eq(localCredentials.personId, personId));
		await tx.delete(passkeys).where(eq(passkeys.personId, personId));
		await tx.delete(recoveryCodes).where(eq(recoveryCodes.personId, personId));
		await tx.delete(pendingLogins).where(eq(pendingLogins.personId, personId));
		await tx.delete(sessions).where(eq(sessions.personId, personId));
		// Alte Links gelten nicht weiter. Löschen statt verbrauchen, damit sie nicht zur Grenze
		// je Stunde zählen und die Person sofort einen neuen anfordern kann
		await tx.delete(passwordResets).where(eq(passwordResets.personId, personId));
	});
	const eintrag = {
		category: 'admin' as const,
		actorId: p.personId,
		tenantId: konto.tenantId,
		entityType: 'person',
		entityId: personId,
		ip
	};
	await audit({ ...eintrag, action: 'person.second_factor_reset' });

	const link = new URL('/anmelden/passwort-vergessen', origin).href;
	try {
		await sendMail({
			to: konto.email,
			subject: 'Dein zweiter Faktor für das Intranet wurde zurückgesetzt',
			text: `Hallo ${konto.name},\n\ndie IT hat deinen zweiten Faktor für das Intranet zurückgesetzt. App, Passkeys, Wiederherstellungscodes und dein bisheriges Passwort gelten nicht mehr, alle Anmeldungen wurden beendet.\n\nSo kommst du wieder hinein:\n1. Leg über „Passwort vergessen“ ein neues Passwort fest: ${link}\n2. Melde dich damit an und richte den zweiten Faktor neu ein.\n\nHast du das nicht mit der IT besprochen? Dann melde dich bitte sofort dort.`,
			// nosemgrep: javascript.lang.security.html-in-template-string -- Name und Link mit escapeHtml
			html: `<p>Hallo ${escapeHtml(konto.name)},</p><p>die IT hat deinen zweiten Faktor für das Intranet zurückgesetzt. App, Passkeys, Wiederherstellungscodes und dein bisheriges Passwort gelten nicht mehr, alle Anmeldungen wurden beendet.</p><p>So kommst du wieder hinein:</p><ol><li>Leg über <a href="${escapeHtml(link)}">Passwort vergessen</a> ein neues Passwort fest.</li><li>Melde dich damit an und richte den zweiten Faktor neu ein.</li></ol><p>Hast du das nicht mit der IT besprochen? Dann melde dich bitte sofort dort.</p>`
		});
	} catch (err) {
		console.error('Hinweis zum zweiten Faktor nicht verschickt:', err);
		await audit({ ...eintrag, action: 'person.second_factor_mail_failed' });
		return { name: konto.name, mailVerschickt: false };
	}
	return { name: konto.name, mailVerschickt: true };
}

/** Meldung für die Oberfläche nach dem Zurücksetzen */
export function zurueckgesetztText(r: { name: string; mailVerschickt: boolean }): string {
	return r.mailVerschickt
		? `Zweiter Faktor zurückgesetzt. ${r.name} bekommt eine E-Mail mit den nächsten Schritten.`
		: `Zweiter Faktor zurückgesetzt, aber die E-Mail konnte nicht gesendet werden. Sag ${r.name} bitte Bescheid: neues Passwort über „Passwort vergessen?“ auf der Anmeldeseite.`;
}
