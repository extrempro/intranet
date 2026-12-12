import { APP_VERSION, releaseNotes } from '#lib/server/changelog.ts';
import { neuerungsHinweis } from '#lib/neue-version.ts';
import { initials } from '#lib/format.ts';
import { canSeeAdministration, type Principal } from '#lib/server/auth/access.ts';
import { photosOf } from '#lib/server/people.ts';
import {
	getHelpSeen,
	getNewsSeen,
	getVersionHint,
	markNewsSeen,
	markVersionSeen
} from '#lib/server/preferences.ts';
import { countNewNews } from '#lib/server/news.ts';
import { darfEntwurf } from '#lib/server/entwuerfe.ts';
import { takeFlash } from '#lib/server/flash.ts';
import { requirePrincipal } from '#lib/server/auth/guard.ts';
import { unreadConversations } from '#lib/server/messages.ts';
import { unreadCount } from '#lib/server/notify.ts';
import { accentStyle, brandingFor } from '#lib/server/tenant-branding.ts';
import { MENUE_COOKIE, menueLesen } from '#lib/menue.ts';
import { navAreas } from '#lib/nav.ts';
import { ALL_TOUR_KEYS } from '#lib/tours.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url, cookies }) => {
	// Zähler der Glocke bei jedem Seitenwechsel neu laden
	void url.pathname;
	const principal = requirePrincipal(locals);
	const person = locals.person!;
	// Ansicht als … (Kap. 14): nichts Persönliches der Person, nichts als gesehen merken
	const ansicht = locals.ansicht ?? null;
	const [branding, ungelesen, nachrichten, fotos, hilfeGesehen, neueBeitraege, neuInVersion] =
		await Promise.all([
			brandingFor(person.tenantId),
			ansicht ? 0 : unreadCount(person.id),
			ansicht ? 0 : unreadConversations(principal),
			photosOf([person.id]),
			ansicht ? [...ALL_TOUR_KEYS] : getHelpSeen(person.id),
			ansicht ? 0 : neueNeuigkeiten(principal, url.pathname),
			ansicht ? null : neuerungen(person.id, url.pathname)
		]);
	return {
		ich: {
			name: person.displayName,
			kuerzel: initials(person.displayName),
			foto: fotos.get(person.id) ?? null,
			mandant: branding.name,
			mandantKurz: branding.short
		},
		logo: { hell: branding.logoHell, dunkel: branding.logoDunkel },
		rechtliches: { datenschutz: branding.datenschutz, impressum: branding.impressum },
		/** Version für die Fußzeile („Neu im Intranet“) */
		version: APP_VERSION,
		/** In der Teams-App: ohne eigene Kopfzeile (Teams zeigt App-Name und Symbol) */
		inTeams: locals.teams,
		akzent: accentStyle(branding),
		theme: locals.theme,
		darfVerwaltung: canSeeAdministration(principal),
		darfEntwuerfe: darfEntwurf(principal),
		// Redaktion: ganze Arbeitsliste; Moderation: nur Abschnitt Schwarzes Brett (Kap. 10)
		darfRedaktion: principal.roles.some(
			(r) => r.role === 'redaktion' || r.role === 'moderation_schwarzes_brett'
		),
		ungelesen,
		nachrichten,
		meldung: takeFlash(cookies),
		hilfeGesehen,
		neueBeitraege,
		/** Hauptmenü ein-/ausgeklappt und offene Bereiche (je Gerät, Cookie) */
		menue: menueLesen(
			cookies.get(MENUE_COOKIE),
			navAreas().map((a) => a.key)
		),
		/** Nach einem Update einmal: „Neu in Version …“ */
		neuInVersion,
		/** Ansicht als … (Kap. 14): Band oben auf jeder Seite */
		ansicht: ansicht ? { name: ansicht.name, bis: ansicht.bis } : null
	};
};

/**
 * Zähler „neue Beiträge“ an Aktuelles/Neuigkeiten. Wer die Neuigkeiten
 * öffnet, hat sie gesehen; beim allerersten Besuch beginnt die Zählung jetzt.
 */
async function neueNeuigkeiten(principal: Principal, pfad: string): Promise<number> {
	if (pfad === '/neuigkeiten') {
		await markNewsSeen(principal.personId);
		return 0;
	}
	const seit = await getNewsSeen(principal.personId);
	if (!seit) {
		await markNewsSeen(principal.personId);
		return 0;
	}
	return countNewNews(principal, seit);
}

/** Hinweis „Neu in Version …“: einmal je Person und Version (abschaltbar unter Konto). */
async function neuerungen(
	personId: string,
	pfad: string
): Promise<{ version: string; titel: string } | null> {
	const e = neuerungsHinweis(await getVersionHint(personId), APP_VERSION, pfad);
	if (e.merken) await markVersionSeen(personId, APP_VERSION);
	const eintrag = releaseNotes()[0];
	return e.zeigen && eintrag ? { version: eintrag.version, titel: eintrag.title } : null;
}
