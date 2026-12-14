import { error, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/audit.ts';
import { bestaetigtBis } from '#lib/server/auth/bestaetigung.ts';
import { requirePrincipal } from '#lib/server/auth/guard.ts';
import { datenexport } from '#lib/server/datenexport.ts';
import { zipAntwort } from '#lib/server/datenexport-antwort.ts';
import { exportLimit, wait } from '#lib/server/rate-limit.ts';
import type { RequestHandler } from './$types';

/** Eigene Daten als ZIP (Kap. 15): nur nach erneuter Anmeldung, nie in „Ansicht als …“. */
export const GET: RequestHandler = async ({ locals, getClientAddress }) => {
	const p = requirePrincipal(locals);
	if (p.ansicht || locals.ansicht) error(403, 'In der Ansicht als … gibt es keinen Datenexport.');
	if (!bestaetigtBis(locals)) redirect(303, '/bestaetigen?ziel=/konto/daten');
	if (!exportLimit.hit(`selbst:${p.personId}`))
		error(
			429,
			`Zu viele Exporte. Versuch es in ${wait(exportLimit.retryAfter(`selbst:${p.personId}`))} noch einmal.`
		);
	const { name, data } = await datenexport(p.personId);
	await audit({
		category: 'security',
		action: 'datenexport',
		actorId: p.personId,
		tenantId: p.tenantId,
		entityType: 'person',
		entityId: p.personId,
		ip: getClientAddress()
	});
	return zipAntwort(name, data);
};
