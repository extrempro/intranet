/**
 * Infoterminals (Kap. 8.18): Kopplung und Gerätetoken. Ein Terminal ist keine
 * Person und hat keine Sitzung. Im Cookie steht ein zufälliges Token, in der
 * Datenbank nur sein SHA-256; ebenso beim einmaligen Kopplungscode.
 */
import { randomInt } from 'node:crypto';
import { redirect, type Cookies } from '@sveltejs/kit';
import { and, eq, gt } from 'drizzle-orm';
import { audit } from '../audit.ts';
import { randomToken, sha256Hex } from '../crypto.ts';
import { db } from '../db/index.ts';
import { terminals } from '../db/schema.ts';

export const TERMINAL_COOKIE = '__Host-intranet-terminal';
/** Browser begrenzen Cookies auf 400 Tage; bei Benutzung täglich verlängert. */
const COOKIE_TAGE = 400;
/** Nach so vielen Tagen ohne Kontakt gilt die Kopplung nicht mehr */
export const TERMINAL_RUHEND_TAGE = 90;
const GESEHEN_MS = 5 * 60_000;
export const CODE_MINUTEN = 60;

/** Ohne leicht verwechselbare Zeichen (0/O, 1/I/L, U/V) */
const ZEICHEN = '23456789ABCDEFGHJKMNPQRSTWXYZ';
const CODE_LAENGE = 10;

export interface TerminalGeraet {
	id: string;
	tenantId: string;
	locationId: string | null;
	name: string;
}

export function neuerCode(): string {
	let c = '';
	for (let i = 0; i < CODE_LAENGE; i++) c += ZEICHEN[randomInt(ZEICHEN.length)];
	return c;
}

/** Zur Anzeige: „ABCDE-FGHJK“ */
export const codeAnzeige = (c: string) => `${c.slice(0, 5)}-${c.slice(5)}`;

const codeNormal = (v: string) => v.toUpperCase().replace(/[\s-]/g, '');

function setTerminalCookie(cookies: Cookies, token: string) {
	cookies.set(TERMINAL_COOKIE, token, {
		path: '/',
		httpOnly: true,
		secure: true,
		sameSite: 'lax',
		maxAge: COOKIE_TAGE * 24 * 60 * 60
	});
}

export function deleteTerminalCookie(cookies: Cookies) {
	cookies.delete(TERMINAL_COOKIE, { path: '/', httpOnly: true, secure: true, sameSite: 'lax' });
}

/** Prüft das Gerätetoken; entfernte oder neu gekoppelte Terminals gelten sofort nicht mehr. */
export async function terminalPruefen(
	token: string,
	cookies: Cookies
): Promise<TerminalGeraet | null> {
	const [t] = await db
		.select({
			id: terminals.id,
			tenantId: terminals.tenantId,
			locationId: terminals.locationId,
			name: terminals.name,
			lastSeenAt: terminals.lastSeenAt
		})
		.from(terminals)
		.where(eq(terminals.tokenHash, sha256Hex(token)));
	if (!t) return null;
	const { lastSeenAt, ...geraet } = t;
	const jetzt = new Date();
	// Lange kein Kontakt (Gerät verloren, Token kopiert): neu koppeln
	if (lastSeenAt && jetzt.getTime() - lastSeenAt.getTime() > TERMINAL_RUHEND_TAGE * 86_400_000)
		return null;
	if (!lastSeenAt || jetzt.getTime() - lastSeenAt.getTime() > GESEHEN_MS) {
		await db.update(terminals).set({ lastSeenAt: jetzt }).where(eq(terminals.id, t.id));
		setTerminalCookie(cookies, token);
	}
	return geraet;
}

/** Code einlösen (einmalig, atomar) und das Gerätetoken ins Cookie schreiben. */
export async function terminalKoppeln(
	eingabe: string,
	cookies: Cookies,
	ip: string
): Promise<boolean> {
	const code = codeNormal(eingabe);
	const token = randomToken();
	const jetzt = new Date();
	const [t] =
		code.length === CODE_LAENGE
			? await db
					.update(terminals)
					.set({
						codeHash: null,
						codeExpiresAt: null,
						tokenHash: sha256Hex(token),
						pairedAt: jetzt,
						lastSeenAt: jetzt
					})
					.where(and(eq(terminals.codeHash, sha256Hex(code)), gt(terminals.codeExpiresAt, jetzt)))
					.returning({ id: terminals.id, tenantId: terminals.tenantId })
			: [];
	await audit({
		category: 'security',
		action: t ? 'terminal.paired' : 'terminal.pair_failed',
		tenantId: t?.tenantId,
		entityType: 'terminal',
		entityId: t?.id,
		ip
	});
	if (!t) return false;
	setTerminalCookie(cookies, token);
	return true;
}

/** Für jede Seite unter /terminal: gekoppeltes Gerät oder zur Kopplung. */
export function requireTerminal(locals: App.Locals): TerminalGeraet {
	if (!locals.terminal) redirect(303, '/terminal/koppeln');
	return locals.terminal;
}
