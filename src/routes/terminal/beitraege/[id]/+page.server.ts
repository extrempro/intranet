import { error } from '@sveltejs/kit';
import { requireTerminal } from '#lib/server/auth/terminal.ts';
import { qrCode, terminalBeitrag } from '#lib/server/terminals.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const beitrag = await terminalBeitrag(requireTerminal(locals), params.id);
	if (!beitrag) error(404, 'Diesen Beitrag gibt es hier nicht oder nicht mehr.');
	return { beitrag, qr: qrCode(`${url.origin}/neuigkeiten/${beitrag.id}`) };
};
