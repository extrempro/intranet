import { error } from '@sveltejs/kit';
import { berlinNow } from '#lib/canteen.ts';
import { requireTerminal } from '#lib/server/auth/terminal.ts';
import { qrCode, terminalTermin } from '#lib/server/terminals.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const termin = await terminalTermin(requireTerminal(locals), params.id);
	if (!termin) error(404, 'Diesen Termin gibt es hier nicht oder nicht mehr.');
	return { termin, heute: berlinNow().date, qr: qrCode(`${url.origin}/kalender/${termin.id}`) };
};
