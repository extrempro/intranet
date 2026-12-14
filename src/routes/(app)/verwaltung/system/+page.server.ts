import { error, fail } from '@sveltejs/kit';
import { version } from '$app/env';
import {
	alarmEinstellung,
	pruefeAdresse,
	sendeAlarmMail,
	speichereAlarm
} from '#lib/server/alarm.ts';
import { audit } from '#lib/server/audit.ts';
import { isSystemAdmin } from '#lib/server/auth/access.ts';
import { bestaetigungFehlt } from '#lib/server/auth/bestaetigung.ts';
import { getEntraConfig } from '#lib/server/auth/entra.ts';
import { lastSync, syncRunning } from '#lib/server/auth/entra-sync.ts';
import { requirePrincipal } from '#lib/server/auth/guard.ts';
import { mailConfigured } from '#lib/server/mail.ts';
import { limiter, wait } from '#lib/server/rate-limit.ts';
import { startklar } from '#lib/server/startklar.ts';
import { statusToken } from '#lib/server/status-token.ts';
import { backupStatus, systemStatus } from '#lib/server/system.ts';
import { zustand } from '#lib/server/zustand.ts';
import type { Actions, PageServerLoad } from './$types';

/** Test-Mails je Person */
const testLimit = limiter(5, 10 * 60_000);

function requireSystemAdmin(locals: App.Locals) {
	const p = requirePrincipal(locals);
	if (!isSystemAdmin(p)) error(403, 'Dafür fehlt dir das Recht.');
	return p;
}

/** System (Kap. 14): Version, Zustand, Sicherungen; Entra-Abgleich nur als Zustand (Pflege unter Anmeldung). Betrifft alle Mandanten, daher nur System-Admins. */
export const load: PageServerLoad = async ({ locals, getClientAddress }) => {
	requireSystemAdmin(locals);
	let adresse: string | null;
	try {
		adresse = getClientAddress();
	} catch {
		adresse = null;
	}
	return {
		startklar: await startklar(adresse),
		system: await systemStatus(version),
		sicherung: await backupStatus(),
		client: {
			adresse,
			header: process.env.ADDRESS_HEADER?.trim() || null
		},
		abgleich: {
			eingerichtet: Boolean(await getEntraConfig()),
			laeuft: syncRunning(),
			letzter: await lastSync()
		},
		ueberwachung: {
			zustand: await zustand(),
			statusAktiv: statusToken() !== null,
			alarm: await alarmEinstellung(),
			mail: await mailConfigured()
		}
	};
};

export const actions: Actions = {
	alarm: async ({ request, locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const b = bestaetigungFehlt(locals);
		if (b) return b;
		const roh = String((await request.formData()).get('adresse') ?? '').slice(0, 300);
		const r = pruefeAdresse(roh);
		if ('fehler' in r) return fail(400, { bereich: 'alarm', fehler: r.fehler, wert: roh });
		const vorher = await alarmEinstellung();
		await speichereAlarm({ adresse: r.adresse }, p.personId);
		await audit({
			category: 'admin',
			action: 'settings.update',
			actorId: p.personId,
			entityType: 'setting',
			entityId: 'alarm',
			details: { vorher: vorher.adresse, nachher: r.adresse },
			ip: getClientAddress()
		});
		return { bereich: 'alarm', gespeichert: true };
	},

	alarmTest: async ({ locals, getClientAddress }) => {
		const p = requireSystemAdmin(locals);
		const { adresse } = await alarmEinstellung();
		if (!adresse)
			return fail(400, { bereich: 'alarmTest', fehler: 'Erst eine Alarm-Adresse eintragen.' });
		if (!(await mailConfigured()))
			return fail(400, {
				bereich: 'alarmTest',
				fehler: 'Der E-Mail-Versand ist nicht eingerichtet (Verwaltung → Benachrichtigungen).'
			});
		if (!testLimit.hit(p.personId))
			return fail(429, {
				bereich: 'alarmTest',
				fehler: `Zu viele Test-Mails. Versuch es in ${wait(testLimit.retryAfter(p.personId))} noch einmal.`
			});
		await audit({
			category: 'admin',
			action: 'alarm.test',
			actorId: p.personId,
			entityType: 'setting',
			entityId: 'alarm',
			ip: getClientAddress()
		});
		try {
			await sendeAlarmMail(adresse, ['Test: Alarm-Mails kommen an.']);
		} catch {
			return fail(502, {
				bereich: 'alarmTest',
				fehler: 'Die Test-Mail konnte nicht gesendet werden. Prüf die E-Mail-Einstellungen.'
			});
		}
		return { bereich: 'alarmTest', ergebnis: `Test-Mail an ${adresse} gesendet.` };
	}
};
