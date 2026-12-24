import { requireTerminal } from '#lib/server/auth/terminal.ts';
import { qrCode, terminalStart } from '#lib/server/terminals.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const t = requireTerminal(locals);
	return { ...(await terminalStart(t)), qr: qrCode(`${url.origin}/`) };
};
