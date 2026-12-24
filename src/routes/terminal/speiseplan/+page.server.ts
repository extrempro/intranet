import { error } from '@sveltejs/kit';
import { requireTerminal } from '#lib/server/auth/terminal.ts';
import { terminalSpeiseplan } from '#lib/server/terminals.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const s = await terminalSpeiseplan(requireTerminal(locals), url.searchParams.get('plan'));
	if (!s) error(404, 'Für dieses Infoterminal ist kein Standort eingestellt.');
	return s;
};
