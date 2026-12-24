import { error, fail } from '@sveltejs/kit';
import { canSeeAdministration } from '#lib/server/auth/access.ts';
import { bestaetigungFehlt } from '#lib/server/auth/bestaetigung.ts';
import { requirePrincipal, requireThat } from '#lib/server/auth/guard.ts';
import {
	terminalAnlegen,
	terminalEntfernen,
	TerminalFehler,
	terminalNeuerCode,
	terminalVerwaltung
} from '#lib/server/terminals.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const p = requirePrincipal(locals);
	if (!canSeeAdministration(p)) error(403, 'Dafür fehlt dir das Recht.');
	return { ...(await terminalVerwaltung(p)), adresse: `${url.origin}/terminal` };
};

function wrap<T>(fn: () => Promise<T>) {
	return fn().catch((err) => {
		if (err instanceof TerminalFehler) return fail(400, { fehler: err.message });
		throw err;
	});
}

export const actions: Actions = {
	anlegen: async ({ request, locals, getClientAddress }) => {
		const p = requirePrincipal(locals);
		requireThat(canSeeAdministration(p));
		const b = bestaetigungFehlt(locals);
		if (b) return b;
		const f = await request.formData();
		return wrap(async () => ({
			kopplung: await terminalAnlegen(
				p,
				{
					tenantId: String(f.get('mandant') ?? ''),
					locationId: String(f.get('standort') ?? ''),
					name: String(f.get('name') ?? '')
				},
				getClientAddress()
			)
		}));
	},
	code: async ({ request, locals, getClientAddress }) => {
		const p = requirePrincipal(locals);
		requireThat(canSeeAdministration(p));
		const b = bestaetigungFehlt(locals);
		if (b) return b;
		const f = await request.formData();
		return wrap(async () => ({
			kopplung: await terminalNeuerCode(p, String(f.get('id') ?? ''), getClientAddress())
		}));
	},
	// Entfernen sperrt nur: bewusst ohne erneute Anmeldung, damit es schnell geht
	entfernen: async ({ request, locals, getClientAddress }) => {
		const p = requirePrincipal(locals);
		requireThat(canSeeAdministration(p));
		const f = await request.formData();
		return wrap(async () => ({
			entfernt: await terminalEntfernen(p, String(f.get('id') ?? ''), getClientAddress())
		}));
	}
};
