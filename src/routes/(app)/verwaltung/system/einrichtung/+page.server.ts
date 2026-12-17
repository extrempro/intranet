import { error } from '@sveltejs/kit';
import { einrichtungsSchritte, fortschritt, naechsterOffener } from '#lib/einrichtung-schritte.ts';
import { isSystemAdmin } from '#lib/server/auth/access.ts';
import { requirePrincipal } from '#lib/server/auth/guard.ts';
import { inhalteStand, startklar } from '#lib/server/startklar.ts';
import type { PageServerLoad } from './$types';

/** Geführte Einrichtung: die Punkte von „Startklar“ und die ersten Inhalte, Schritt für Schritt. Nur lesen, nur System-Admins. */
export const load: PageServerLoad = async ({ locals, url, getClientAddress }) => {
	const p = requirePrincipal(locals);
	if (!isSystemAdmin(p)) error(403, 'Dafür fehlt dir das Recht.');
	let adresse: string | null;
	try {
		adresse = getClientAddress();
	} catch {
		adresse = null;
	}
	const [punkte, inhalte] = await Promise.all([startklar(adresse), inhalteStand()]);
	const schritte = einrichtungsSchritte(punkte, inhalte);
	const wunsch = Number(url.searchParams.get('schritt'));
	const nr =
		Number.isInteger(wunsch) && wunsch >= 1 && wunsch <= schritte.length
			? wunsch - 1
			: naechsterOffener(schritte);
	return { schritte, nr, fortschritt: fortschritt(schritte) };
};
