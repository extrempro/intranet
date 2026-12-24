import { accentStyle, brandingFor, mainBranding } from '#lib/server/tenant-branding.ts';
import type { LayoutServerLoad } from './$types';

/** Rahmen der Infoterminals (Kap. 8.18). Das Gerät prüft jede Seite selbst. */
export const load: LayoutServerLoad = async ({ locals }) => {
	const b = locals.terminal ? await brandingFor(locals.terminal.tenantId) : await mainBranding();
	return {
		gekoppelt: Boolean(locals.terminal),
		marke: { name: b.name, kurz: b.short, logoHell: b.logoHell, logoDunkel: b.logoDunkel },
		akzent: accentStyle(b)
	};
};
