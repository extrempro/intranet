import { redirect } from '@sveltejs/kit';
import { ansichtBeenden } from '#lib/server/auth/ansicht.ts';
import type { Actions, PageServerLoad } from './$types';

/** Ansicht als … (Kap. 14): Hinweis zu gesperrten Bereichen und „Beenden“. */
export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.ansicht) redirect(303, '/');
	const gesperrt = url.searchParams.get('gesperrt');
	return {
		name: locals.ansicht.name,
		bis: locals.ansicht.bis,
		gesperrt: gesperrt === 'aktion' ? 'aktion' : gesperrt ? 'bereich' : null
	};
};

export const actions: Actions = {
	beenden: async ({ locals, getClientAddress }) => {
		const ziel = locals.person;
		if (locals.ansicht && locals.session && ziel) {
			await ansichtBeenden(
				locals.session.id,
				locals.ansicht.adminId,
				{ id: ziel.id, tenantId: ziel.tenantId },
				'beendet',
				getClientAddress()
			);
			redirect(303, `/verwaltung/benutzer/${ziel.id}`);
		}
		redirect(303, '/');
	}
};
