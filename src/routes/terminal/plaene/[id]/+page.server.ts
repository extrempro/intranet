import { error } from '@sveltejs/kit';
import { requireTerminal } from '#lib/server/auth/terminal.ts';
import { qrCode, terminalPlan } from '#lib/server/terminals.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const plan = await terminalPlan(requireTerminal(locals), params.id);
	if (!plan) error(404, 'Diesen Plan gibt es hier nicht oder nicht mehr.');
	return { plan, qr: qrCode(`${url.origin}/plaene/${plan.id}`) };
};
