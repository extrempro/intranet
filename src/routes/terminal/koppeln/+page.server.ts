import { fail, redirect } from '@sveltejs/kit';
import { terminalKoppeln } from '#lib/server/auth/terminal.ts';
import { terminalCodeLimit } from '#lib/server/rate-limit.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (locals.terminal) redirect(303, '/terminal');
	return { angemeldet: Boolean(locals.person) };
};

export const actions: Actions = {
	default: async ({ request, locals, cookies, getClientAddress }) => {
		if (locals.terminal) redirect(303, '/terminal');
		// Sonst wäre die Person in diesem Browser ausgesperrt und ihre Sitzung bliebe am Gerät
		if (locals.person)
			return fail(400, { fehler: 'Melde dich in diesem Browser zuerst ab und kopple dann.' });
		const ip = getClientAddress();
		if (!terminalCodeLimit.hit(ip))
			return fail(429, { fehler: 'Zu viele Versuche. Warte bitte zehn Minuten.' });
		const code = String((await request.formData()).get('code') ?? '').slice(0, 40);
		if (!(await terminalKoppeln(code, cookies, ip)))
			return fail(400, {
				fehler: 'Der Code passt nicht oder ist abgelaufen. Erzeuge in der Verwaltung einen neuen.'
			});
		redirect(303, '/terminal');
	}
};
