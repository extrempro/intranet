import { bestaetigtBis } from '#lib/server/auth/bestaetigung.ts';
import { requirePrincipal } from '#lib/server/auth/guard.ts';
import type { PageServerLoad } from './$types';

/** Meine Daten (Kap. 15): Kopie aller Daten über die Person als ZIP. */
export const load: PageServerLoad = async ({ locals }) => {
	requirePrincipal(locals);
	return { bestaetigt: bestaetigtBis(locals) !== null };
};
