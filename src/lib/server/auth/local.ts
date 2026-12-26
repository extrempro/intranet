/**
 * Lokale Konten (Kap. 4.2): Einladung, Passwort, zweiter Faktor, Wiederherstellungscodes.
 * Ablauf: Einladung → Passwort setzen → zweiten Faktor einrichten → Codes sichern → Sitzung.
 * Anmeldung: Passwort → TOTP, Passkey oder Wiederherstellungscode → Sitzung.
 */
import type { Cookies } from '@sveltejs/kit';
import { and, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import {
	checkPasswordPolicy,
	normalizePolicy,
	type PasswordPolicy,
	type PasswordProblem
} from '../../password.ts';
import { tenantFromEmail } from '../../tenant.ts';
import { getSetting } from '../settings.ts';
import { audit } from '../audit.ts';
import { seedFavorites } from '../preferences.ts';
import { decryptSecret, encryptSecret, randomToken, sha256Hex } from '../crypto.ts';
import { db } from '../db/index.ts';
import {
	invitations,
	localCredentials,
	passkeys,
	pendingLogins,
	persons,
	recoveryCodes,
	tenantDomains
} from '../db/schema.ts';
import { escapeHtml, sendMail } from '../mail.ts';
import { anmeldungBesteht, kontoSperren } from './konto-sperre.ts';
import { burnPasswordTime, hashPassword, isPwnedPassword, verifyPassword } from './password.ts';
import { generateRecoveryCodes, normalizeRecoveryCode } from './recovery.ts';
import { geraetBekannt } from './geraet.ts';
import { gueltigeVersuche, remainingWaitMs, versuchOhneKonto } from './throttle.ts';
import { verifyTotpStep } from './totp.ts';

export const PENDING_COOKIE = '__Host-intranet-anmeldung';
const PENDING_TTL_MS = 15 * 60 * 1000;
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Einladung
// ---------------------------------------------------------------------------

export type InviteResult =
	| { ok: true; personId: string }
	| { ok: false; reason: 'unknown_domain' | 'forbidden' | 'exists' | 'mail_failed' };

export async function inviteLocalPerson(input: {
	email: string;
	displayName: string;
	invitedBy: string;
	origin: string;
	ip: string;
	/** Darf die einladende Person Konten in diesem Mandanten anlegen? */
	mayInvite: (tenantId: string) => boolean;
	/** Fester Mandant statt Ableitung aus der Domain (Betreiber-Konten externer Firmen). */
	tenantId?: string;
}): Promise<InviteResult> {
	const email = input.email.trim();
	const domains = Object.fromEntries(
		(await db.select().from(tenantDomains)).map((d) => [d.domain, d.tenantId])
	);
	const tenantId = input.tenantId ?? tenantFromEmail(email, domains);
	if (!tenantId) return { ok: false, reason: 'unknown_domain' };
	if (!input.mayInvite(tenantId)) return { ok: false, reason: 'forbidden' };

	const [existing] = await db
		.select()
		.from(persons)
		.where(sql`lower(${persons.email}) = lower(${email})`);
	// Erneut einladen geht nur, solange die Einladung nicht angenommen ist.
	if (existing && !(existing.authSource === 'local' && existing.status === 'invited')) {
		return { ok: false, reason: 'exists' };
	}

	const token = randomToken();
	const personId = await db.transaction(async (tx) => {
		let id = existing?.id;
		if (!id) {
			const [row] = await tx
				.insert(persons)
				.values({
					tenantId,
					email,
					displayName: input.displayName.trim(),
					authSource: 'local',
					status: 'invited'
				})
				.returning({ id: persons.id });
			id = row.id;
			await tx.insert(localCredentials).values({ personId: id });
		}
		// Ältere Einladungen werden ungültig
		await tx.delete(invitations).where(eq(invitations.personId, id));
		await tx.insert(invitations).values({
			tokenHash: sha256Hex(token),
			personId: id,
			expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
			createdBy: input.invitedBy
		});
		return id;
	});
	// Neue Person: Standard-Favoriten ihres Mandanten (Kap. 7)
	if (!existing) await seedFavorites(personId, tenantId);

	const link = new URL(`/einladung/${token}`, input.origin).href;
	const name = input.displayName.trim();
	try {
		await sendMail({
			to: email,
			subject: 'Deine Einladung ins Intranet',
			text: `Hallo ${name},\n\ndu bist ins Intranet eingeladen. Leg dein Passwort und deinen zweiten Faktor hier fest:\n${link}\n\nDer Link gilt 7 Tage und nur einmal.`,
			// nosemgrep: javascript.lang.security.html-in-template-string -- Name und Link mit escapeHtml
			html: `<p>Hallo ${escapeHtml(name)},</p><p>du bist ins Intranet eingeladen. Leg dein Passwort und deinen zweiten Faktor hier fest:</p><p><a href="${escapeHtml(link)}">Einladung annehmen</a></p><p>Der Link gilt 7 Tage und nur einmal.</p>`
		});
	} catch (err) {
		console.error('Einladung konnte nicht gesendet werden:', err);
		await audit({
			category: 'admin',
			action: 'invitation.mail_failed',
			actorId: input.invitedBy,
			tenantId,
			entityType: 'person',
			entityId: personId,
			ip: input.ip
		});
		return { ok: false, reason: 'mail_failed' };
	}

	await audit({
		category: 'admin',
		action: existing ? 'invitation.resent' : 'invitation.created',
		actorId: input.invitedBy,
		tenantId,
		entityType: 'person',
		entityId: personId,
		ip: input.ip
	});
	return { ok: true, personId };
}

export async function findInvitation(token: string) {
	const [row] = await db
		.select({
			personId: invitations.personId,
			displayName: persons.displayName,
			email: persons.email
		})
		.from(invitations)
		.innerJoin(persons, eq(persons.id, invitations.personId))
		.where(
			and(
				eq(invitations.tokenHash, sha256Hex(token)),
				isNull(invitations.usedAt),
				gt(invitations.expiresAt, new Date()),
				eq(persons.status, 'invited')
			)
		);
	return row ?? null;
}

/** Passwortrichtlinie aus Verwaltung → Anmeldung (Kap. 4.2). */
export async function passwordPolicy(): Promise<PasswordPolicy> {
	return normalizePolicy(await getSetting<unknown>('password.policy', null));
}

export type NewPasswordProblem = PasswordProblem | 'pwned' | 'mismatch';

/** Richtlinie und HIBP. Ist HIBP nicht erreichbar, wird angenommen und protokolliert. */
export async function checkNewPassword(
	password: string,
	repeat: string,
	ctx: { personId: string; ip: string }
): Promise<NewPasswordProblem | null> {
	if (password !== repeat) return 'mismatch';
	const policy = checkPasswordPolicy(password, (await passwordPolicy()).minLength);
	if (policy) return policy;
	const pwned = await isPwnedPassword(password);
	if (pwned === null) {
		await audit({
			category: 'security',
			action: 'password.hibp_unavailable',
			actorId: ctx.personId,
			ip: ctx.ip
		});
	}
	return pwned ? 'pwned' : null;
}

/** Setzt das Passwort und verbraucht die Einladung. */
export async function acceptInvitation(token: string, personId: string, password: string) {
	const passwordHash = await hashPassword(password);
	return db.transaction(async (tx) => {
		const used = await tx
			.update(invitations)
			.set({ usedAt: new Date() })
			.where(and(eq(invitations.tokenHash, sha256Hex(token)), isNull(invitations.usedAt)))
			.returning({ personId: invitations.personId });
		if (used.length !== 1 || used[0].personId !== personId) return false;
		await tx
			.update(localCredentials)
			.set({ passwordHash, passwordChangedAt: new Date(), ...KEINE_FEHLVERSUCHE })
			.where(eq(localCredentials.personId, personId));
		return true;
	});
}

// ---------------------------------------------------------------------------
// Anmeldung mit Passwort
// ---------------------------------------------------------------------------

export type PasswordLoginResult =
	/** hash: Grundlage der Prüfung, für startPending; nie nach außen geben */
	| { ok: true; personId: string; needsSetup: boolean; hash: string }
	| { ok: false; reason: 'invalid' } // bewusst ohne Unterscheidung
	| { ok: false; reason: 'wait'; seconds: number };

/**
 * Zwei getrennte Zähler je Konto. „fremd“: Passwort an einem unbekannten Gerät, das kann
 * jeder versuchen, der die Adresse kennt. „eigen“: alles, was schon etwas voraussetzt
 * (bekanntes Gerät, richtiges Passwort oder eine Sitzung). So sperren Fremde niemanden aus.
 */
type Zaehler = 'eigen' | 'fremd';
const SPALTEN = {
	eigen: { anzahl: localCredentials.failedAttempts, zuletzt: localCredentials.lastFailedAt },
	fremd: {
		anzahl: localCredentials.fremdeFehlversuche,
		zuletzt: localCredentials.fremderFehlversuchAm
	}
};
export const KEINE_FEHLVERSUCHE = {
	failedAttempts: 0,
	lastFailedAt: null,
	fremdeFehlversuche: 0,
	fremderFehlversuchAm: null
};

type Versuch = {
	zaehler: Zaehler;
	warten: number;
	anzahl: number;
	zeit: Date;
	vorher: Date | null;
};

/** Werte für den passenden Zähler, zum Schreiben */
function zaehlerWerte<A, Z>(zaehler: Zaehler, anzahl: A, zuletzt: Z) {
	return zaehler === 'eigen'
		? { failedAttempts: anzahl, lastFailedAt: zuletzt }
		: { fremdeFehlversuche: anzahl, fremderFehlversuchAm: zuletzt };
}

/**
 * Zählt einen Versuch schon vor der Prüfung (Passwort oder Code) und sperrt dabei
 * die Zeile, damit gleichzeitige Anfragen nacheinander zählen. Bei laufender
 * Wartezeit (warten > 0) wird nichts gezählt.
 */
async function versuchZaehlen(
	personId: string,
	zaehler: Zaehler = 'eigen'
): Promise<Versuch | null> {
	return db.transaction(async (tx) => {
		const [stand] = await tx
			.select(SPALTEN[zaehler])
			.from(localCredentials)
			.where(eq(localCredentials.personId, personId))
			.for('update');
		// Konto wurde gerade entfernt
		if (!stand) return null;
		const zeit = new Date();
		const vorher = stand.zuletzt;
		const warten = remainingWaitMs(stand.anzahl, vorher, zeit.getTime());
		if (warten > 0) return { zaehler, warten, anzahl: stand.anzahl, zeit, vorher };
		const anzahl = gueltigeVersuche(stand.anzahl, vorher, zeit.getTime()) + 1;
		await tx
			.update(localCredentials)
			.set(zaehlerWerte(zaehler, anzahl, zeit))
			.where(eq(localCredentials.personId, personId));
		return { zaehler, warten: 0, anzahl, zeit, vorher };
	});
}

/** Passwort richtig: Der Versuch zählt nicht; frühere Fehlversuche bleiben bis zum zweiten Faktor. */
async function versuchZuruecknehmen(personId: string, v: Versuch) {
	const zeit = v.zeit.toISOString();
	const vorher = v.vorher?.toISOString() ?? null;
	const spalte = SPALTEN[v.zaehler];
	await db
		.update(localCredentials)
		.set(
			zaehlerWerte(
				v.zaehler,
				sql`greatest(${spalte.anzahl} - 1, 0)`,
				// Nur zurücksetzen, wenn seither kein anderer Versuch dazukam
				sql`case when ${spalte.zuletzt} = ${zeit}::timestamptz and ${spalte.anzahl} = ${v.anzahl} then ${vorher}::timestamptz else ${spalte.zuletzt} end`
			)
		)
		.where(eq(localCredentials.personId, personId));
}

export async function loginWithPassword(
	email: string,
	password: string,
	ip: string,
	/** Mit den Cookies der Anfrage zählt ein bekanntes Gerät getrennt */
	cookies?: Cookies
): Promise<PasswordLoginResult> {
	const [row] = await db
		.select({
			id: persons.id,
			tenantId: persons.tenantId,
			status: persons.status,
			authSource: persons.authSource,
			cred: localCredentials
		})
		.from(persons)
		.innerJoin(localCredentials, eq(localCredentials.personId, persons.id))
		.where(sql`lower(${persons.email}) = lower(${email.trim()})`);

	if (!row || row.authSource !== 'local' || !row.cred.passwordHash || row.status === 'disabled') {
		// Gleicher Ablauf für jede eingegebene Adresse; Schreibweise wie bei der Suche oben
		const [{ klein }] = await db.execute<{ klein: string }>(
			sql`select lower(${email.trim()}) as klein`
		);
		const warten = versuchOhneKonto(sha256Hex(klein));
		if (warten > 0) return { ok: false, reason: 'wait', seconds: Math.ceil(warten / 1000) };
		await burnPasswordTime(password);
		await audit({
			category: 'security',
			action: 'login.local.failed',
			details: { known: false },
			ip
		});
		return { ok: false, reason: 'invalid' };
	}

	const bekannt = cookies ? geraetBekannt(cookies, row.id, row.cred.passwordHash) : false;
	const versuch = await versuchZaehlen(row.id, bekannt ? 'eigen' : 'fremd');
	if (!versuch) return { ok: false, reason: 'invalid' };
	if (versuch.warten > 0)
		return { ok: false, reason: 'wait', seconds: Math.ceil(versuch.warten / 1000) };

	if (!(await verifyPassword(row.cred.passwordHash, password))) {
		await audit({
			category: 'security',
			action: 'login.local.failed',
			actorId: row.id,
			tenantId: row.tenantId,
			details: { attempt: versuch.anzahl, bekanntesGeraet: bekannt },
			ip
		});
		return { ok: false, reason: 'invalid' };
	}
	await versuchZuruecknehmen(row.id, versuch);

	const [{ count }] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(passkeys)
		.where(eq(passkeys.personId, row.id));
	const hasSecondFactor = row.cred.totpConfirmedAt !== null || count > 0;
	return {
		ok: true,
		personId: row.id,
		needsSetup: !hasSecondFactor || row.status === 'invited',
		hash: row.cred.passwordHash
	};
}

export async function resetFailures(personId: string) {
	await db
		.update(localCredentials)
		.set(KEINE_FEHLVERSUCHE)
		.where(eq(localCredentials.personId, personId));
}

/** Wartezeit für den zweiten Faktor (Raten von Codes). */
async function secondFactorWait(personId: string): Promise<number> {
	const [c] = await db
		.select({ n: localCredentials.failedAttempts, at: localCredentials.lastFailedAt })
		.from(localCredentials)
		.where(eq(localCredentials.personId, personId));
	return c ? Math.ceil(remainingWaitMs(c.n, c.at) / 1000) : 0;
}

// ---------------------------------------------------------------------------
// Halbfertige Anmeldung
// ---------------------------------------------------------------------------

export type Pending = typeof pendingLogins.$inferSelect;

/**
 * hash: Passwort-Hash, mit dem gerade geprüft wurde. Gilt er nicht mehr (Passwort
 * geändert, Konto zurückgesetzt), beginnt keine Anmeldung und es kommt false zurück.
 */
export async function startPending(
	cookies: Cookies,
	personId: string,
	purpose: 'mfa' | 'setup',
	ziel: string,
	hash?: string
): Promise<boolean> {
	const token = randomToken();
	await db.delete(pendingLogins).where(lt(pendingLogins.expiresAt, new Date()));
	const begonnen = await db.transaction(async (tx) => {
		const stand = await kontoSperren(tx, personId);
		if (!stand || (hash !== undefined && stand.passwordHash !== hash)) return false;
		await tx.insert(pendingLogins).values({
			id: sha256Hex(token),
			personId,
			purpose,
			ziel,
			expiresAt: new Date(Date.now() + PENDING_TTL_MS)
		});
		return true;
	});
	if (!begonnen) return false;
	cookies.set(PENDING_COOKIE, token, {
		path: '/',
		httpOnly: true,
		secure: true,
		sameSite: 'strict',
		maxAge: PENDING_TTL_MS / 1000
	});
	return true;
}

export async function getPending(
	cookies: Cookies,
	purpose: 'mfa' | 'setup'
): Promise<Pending | null> {
	const token = cookies.get(PENDING_COOKIE);
	if (!token) return null;
	const [row] = await db
		.select()
		.from(pendingLogins)
		.where(and(eq(pendingLogins.id, sha256Hex(token)), gt(pendingLogins.expiresAt, new Date())));
	return row && row.purpose === purpose ? row : null;
}

export async function updatePending(
	id: string,
	values: Partial<Pick<Pending, 'challenge' | 'pendingTotpEnc' | 'setupDone'>>
) {
	await db.update(pendingLogins).set(values).where(eq(pendingLogins.id, id));
}

export function pendingCookieLoeschen(cookies: Cookies) {
	cookies.delete(PENDING_COOKIE, { path: '/', httpOnly: true, secure: true, sameSite: 'strict' });
}

// ---------------------------------------------------------------------------
// Zweiter Faktor
// ---------------------------------------------------------------------------

/** warten: Sekunden bis zum nächsten Versuch; 0 = geprüft, aber falsch */
export type CodeErgebnis = { ok: true } | { ok: false; warten: number };

const CODE_FALSCH: CodeErgebnis = { ok: false, warten: 0 };

/** Zählt den Versuch vorab. Gibt null zurück, wenn der Code geprüft werden darf. */
async function codeVersuch(personId: string): Promise<CodeErgebnis | null> {
	const versuch = await versuchZaehlen(personId);
	if (!versuch) return CODE_FALSCH;
	return versuch.warten > 0 ? { ok: false, warten: Math.ceil(versuch.warten / 1000) } : null;
}

export async function verifyTotpForPerson(personId: string, code: string): Promise<CodeErgebnis> {
	const [c] = await db
		.select()
		.from(localCredentials)
		.where(eq(localCredentials.personId, personId));
	// Ohne App gibt es nichts zu prüfen; eine laufende Wartezeit wird trotzdem genannt
	if (!c?.totpSecretEnc || !c.totpConfirmedAt)
		return { ok: false, warten: await secondFactorWait(personId) };
	const abgelehnt = await codeVersuch(personId);
	if (abgelehnt) return abgelehnt;
	const step = verifyTotpStep(decryptSecret(c.totpSecretEnc), code, c.totpLastStep);
	if (step === null) return CODE_FALSCH;
	// Bedingt schreiben, damit zwei gleichzeitige Anfragen den Code nicht doppelt nutzen
	const updated = await db
		.update(localCredentials)
		.set({ totpLastStep: step, ...KEINE_FEHLVERSUCHE })
		.where(
			and(
				eq(localCredentials.personId, personId),
				sql`coalesce(${localCredentials.totpLastStep}, -1) < ${step}`
			)
		)
		.returning({ personId: localCredentials.personId });
	return updated.length === 1 ? { ok: true } : CODE_FALSCH;
}

export async function useRecoveryCode(personId: string, input: string): Promise<CodeErgebnis> {
	const abgelehnt = await codeVersuch(personId);
	if (abgelehnt) return abgelehnt;
	const code = normalizeRecoveryCode(input);
	if (code.length !== 12) return CODE_FALSCH;
	const used = await db
		.update(recoveryCodes)
		.set({ usedAt: new Date() })
		.where(
			and(
				eq(recoveryCodes.personId, personId),
				eq(recoveryCodes.codeHash, sha256Hex(code)),
				isNull(recoveryCodes.usedAt)
			)
		)
		.returning({ id: recoveryCodes.id });
	if (used.length !== 1) return CODE_FALSCH;
	await resetFailures(personId);
	return { ok: true };
}

export async function remainingRecoveryCodes(personId: string): Promise<number> {
	const [{ n }] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(recoveryCodes)
		.where(and(eq(recoveryCodes.personId, personId), isNull(recoveryCodes.usedAt)));
	return n;
}

/** Erzeugt 10 neue Codes und macht alle alten ungültig. Gibt die Codes einmalig im Klartext zurück. */
export async function replaceRecoveryCodes(personId: string): Promise<string[]> {
	const codes = generateRecoveryCodes();
	await db.transaction(async (tx) => {
		// Zeile sperren, damit gleichzeitige Anfragen nacheinander ersetzen (immer genau 10 Codes)
		await kontoSperren(tx, personId);
		await tx.delete(recoveryCodes).where(eq(recoveryCodes.personId, personId));
		await tx
			.insert(recoveryCodes)
			.values(codes.map((c) => ({ personId, codeHash: sha256Hex(normalizeRecoveryCode(c)) })));
	});
	return codes;
}

/** Neue Codes im Konto: erzeugen, protokollieren und die Person per E-Mail informieren. */
export async function wiederherstellungscodesErneuern(
	personId: string,
	ip: string
): Promise<string[]> {
	const codes = await replaceRecoveryCodes(personId);
	const [p] = await db
		.select({ email: persons.email, name: persons.displayName, tenantId: persons.tenantId })
		.from(persons)
		.where(eq(persons.id, personId));
	await audit({
		category: 'security',
		action: 'recovery_codes.regenerated',
		actorId: personId,
		tenantId: p?.tenantId,
		ip
	});
	// Nicht auf den Mailserver warten: Die alten Codes gelten schon nicht mehr, die neuen sieht man nur jetzt
	if (p)
		void sendMail({
			to: p.email,
			subject: 'Neue Wiederherstellungscodes für das Intranet',
			text: `Hallo ${p.name},\n\nfür dein Konto im Intranet wurden soeben neue Wiederherstellungscodes erzeugt. Die alten Codes gelten nicht mehr.\n\nWarst du das nicht? Dann wende dich bitte sofort an die IT.`,
			// nosemgrep: javascript.lang.security.html-in-template-string -- Name mit escapeHtml
			html: `<p>Hallo ${escapeHtml(p.name)},</p><p>für dein Konto im Intranet wurden soeben neue Wiederherstellungscodes erzeugt. Die alten Codes gelten nicht mehr.</p><p>Warst du das nicht? Dann wende dich bitte sofort an die IT.</p>`
		})
			.catch(async (err) => {
				console.error('Hinweis nicht verschickt:', err);
				await audit({
					category: 'security',
					action: 'recovery_codes.mail_failed',
					actorId: personId,
					tenantId: p.tenantId,
					ip
				});
			})
			.catch((err) => console.error('Protokoll nicht geschrieben:', err));
	return codes;
}

/** TOTP aus der Einrichtung übernehmen, wenn der Code passt. */
export async function confirmTotpSetup(pending: Pending, code: string): Promise<boolean> {
	if (!pending.pendingTotpEnc) return false;
	const step = verifyTotpStep(decryptSecret(pending.pendingTotpEnc), code, null);
	if (step === null) return false;
	return db.transaction(async (tx) => {
		if (!(await anmeldungBesteht(tx, pending))) return false;
		await tx
			.update(localCredentials)
			.set({
				totpSecretEnc: pending.pendingTotpEnc,
				totpConfirmedAt: new Date(),
				totpLastStep: step
			})
			.where(eq(localCredentials.personId, pending.personId));
		await tx
			.update(pendingLogins)
			.set({ pendingTotpEnc: null })
			.where(eq(pendingLogins.id, pending.id));
		return true;
	});
}

export function encryptTotpKey(key: Uint8Array): string {
	return encryptSecret(key);
}

/** Einrichtung abgeschlossen: Konto wird aktiv. */
export async function activatePerson(personId: string) {
	await db
		.update(persons)
		.set({ status: 'active', lastLoginAt: new Date() })
		.where(and(eq(persons.id, personId), eq(persons.status, 'invited')));
	await db.update(persons).set({ lastLoginAt: new Date() }).where(eq(persons.id, personId));
}

export async function personBasics(personId: string) {
	const [p] = await db
		.select({
			id: persons.id,
			email: persons.email,
			displayName: persons.displayName,
			tenantId: persons.tenantId
		})
		.from(persons)
		.where(eq(persons.id, personId));
	return p ?? null;
}

// ---------------------------------------------------------------------------
// Passwort ändern (Konto → Sicherheit, ASVS V2.1.5/V2.1.6)
// ---------------------------------------------------------------------------

export type ChangePasswordResult =
	| { ok: true; beendet: number }
	| { ok: false; reason: 'wrong' | 'same' | NewPasswordProblem }
	| { ok: false; reason: 'wait'; seconds: number };

/**
 * Aktuelles Passwort zur Bestätigung (Passwort ändern, neue Codes). Fehlversuche
 * zählen wie bei der Anmeldung, damit eine übernommene Sitzung das Passwort
 * nicht durchprobieren kann.
 */
export async function checkCurrentPassword(
	personId: string,
	password: string,
	ip: string
): Promise<
	| { ok: true; hash: string }
	| { ok: false; reason: 'wrong' }
	| { ok: false; reason: 'wait'; seconds: number }
> {
	const [cred] = await db
		.select({ hash: localCredentials.passwordHash })
		.from(localCredentials)
		.where(eq(localCredentials.personId, personId));
	if (!cred?.hash) return { ok: false, reason: 'wrong' };
	const versuch = await versuchZaehlen(personId);
	if (!versuch) return { ok: false, reason: 'wrong' };
	if (versuch.warten > 0)
		return { ok: false, reason: 'wait', seconds: Math.ceil(versuch.warten / 1000) };
	if (!(await verifyPassword(cred.hash, password))) {
		await audit({ category: 'security', action: 'password.confirm_failed', actorId: personId, ip });
		return { ok: false, reason: 'wrong' };
	}
	await versuchZuruecknehmen(personId, versuch);
	return { ok: true, hash: cred.hash };
}

/** Setzt ein neues Passwort und beendet alle anderen Sitzungen. */
export async function changePassword(input: {
	personId: string;
	current: string;
	next: string;
	repeat: string;
	ip: string;
	keepSessionId: string;
}): Promise<ChangePasswordResult> {
	const check = await checkCurrentPassword(input.personId, input.current, input.ip);
	if (!check.ok) return check;
	if (input.next === input.current) return { ok: false, reason: 'same' };
	const problem = await checkNewPassword(input.next, input.repeat, {
		personId: input.personId,
		ip: input.ip
	});
	if (problem) return { ok: false, reason: problem };

	const passwordHash = await hashPassword(input.next);
	const geaendert = await db.transaction(async (tx) => {
		const stand = await kontoSperren(tx, input.personId);
		// Nur, wenn das geprüfte Passwort noch gilt (inzwischen geändert oder zurückgesetzt?)
		if (stand?.passwordHash !== check.hash) return false;
		// Fehlversuche bleiben stehen: Sie gelten auch für den zweiten Faktor
		await tx
			.update(localCredentials)
			.set({ passwordHash, passwordChangedAt: new Date() })
			.where(eq(localCredentials.personId, input.personId));
		// Mit dem alten Passwort begonnene Anmeldungen gelten nicht weiter
		await tx.delete(pendingLogins).where(eq(pendingLogins.personId, input.personId));
		return true;
	});
	if (!geaendert) return { ok: false, reason: 'wrong' };
	const { endOtherSessions } = await import('./session.ts');
	const beendet = await endOtherSessions(input.personId, input.keepSessionId);
	const [p] = await db
		.select({ email: persons.email, name: persons.displayName, tenantId: persons.tenantId })
		.from(persons)
		.where(eq(persons.id, input.personId));
	await audit({
		category: 'security',
		action: 'password.changed',
		actorId: input.personId,
		tenantId: p?.tenantId,
		details: { andereSitzungenBeendet: beendet },
		ip: input.ip
	});
	if (p)
		await sendMail({
			to: p.email,
			subject: 'Dein Passwort für das Intranet wurde geändert',
			text: `Hallo ${p.name},\n\ndein Passwort für das Intranet wurde soeben im Konto geändert. Andere Anmeldungen wurden beendet.\n\nWarst du das nicht? Dann wende dich bitte sofort an die IT.`,
			// nosemgrep: javascript.lang.security.html-in-template-string -- Name und Link mit escapeHtml
			html: `<p>Hallo ${escapeHtml(p.name)},</p><p>dein Passwort für das Intranet wurde soeben im Konto geändert. Andere Anmeldungen wurden beendet.</p><p>Warst du das nicht? Dann wende dich bitte sofort an die IT.</p>`
		}).catch((err) => console.error('Bestätigung nicht verschickt:', err));
	return { ok: true, beendet };
}
