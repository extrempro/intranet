import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { audit } from '#lib/server/audit.ts';
import { isSystemAdmin } from '#lib/server/auth/access.ts';
import { bestaetigtBis } from '#lib/server/auth/bestaetigung.ts';
import { requirePrincipal } from '#lib/server/auth/guard.ts';
import { datenexport } from '#lib/server/datenexport.ts';
import { fremdeSeite, zipAntwort } from '#lib/server/datenexport-antwort.ts';
import { db } from '#lib/server/db/index.ts';
import { persons } from '#lib/server/db/schema.ts';
import { notify } from '#lib/server/notify.ts';
import { exportLimit, wait } from '#lib/server/rate-limit.ts';
import type { RequestHandler } from './$types';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Daten einer Person als ZIP für ein Auskunftsersuchen (Kap. 15): nur
 * System-Admins nach erneuter Anmeldung; im Protokoll, die Person bekommt
 * einen Hinweis in der Glocke.
 */
export const GET: RequestHandler = async ({ locals, params, request, getClientAddress }) => {
	const p = requirePrincipal(locals);
	if (fremdeSeite(request)) error(403, 'Den Export bitte direkt im Intranet starten.');
	if (!isSystemAdmin(p) || p.ansicht || locals.ansicht) error(403, 'Dafür fehlt dir das Recht.');
	if (!GUID.test(params.id)) error(404, 'Diese Person gibt es nicht.');
	const [ziel] = await db
		.select({ id: persons.id, tenantId: persons.tenantId })
		.from(persons)
		.where(eq(persons.id, params.id));
	if (!ziel) error(404, 'Diese Person gibt es nicht.');
	if (!bestaetigtBis(locals)) redirect(303, `/bestaetigen?ziel=/verwaltung/benutzer/${ziel.id}`);
	if (!exportLimit.hit(`admin:${p.personId}`))
		error(
			429,
			`Zu viele Exporte. Versuch es in ${wait(exportLimit.retryAfter(`admin:${p.personId}`))} noch einmal.`
		);
	const { name, data } = await datenexport(ziel.id);
	await audit({
		category: 'admin',
		action: 'datenexport',
		actorId: p.personId,
		tenantId: ziel.tenantId,
		entityType: 'person',
		entityId: ziel.id,
		ip: getClientAddress()
	});
	if (ziel.id !== p.personId) {
		const zeit = new Intl.DateTimeFormat('de-DE', {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: 'Europe/Berlin'
		}).format(new Date());
		await notify('ansicht', [ziel.id], {
			title: `${locals.person?.displayName ?? 'Ein System-Admin'} hat eine Kopie deiner Daten erstellt (${zeit} Uhr).`,
			detail: 'Auskunft',
			link: '/konto/daten'
		});
	}
	return zipAntwort(name, data);
};
