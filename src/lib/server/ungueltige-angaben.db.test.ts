/**
 * Leere und kaputte Angaben in Formularen ergeben eine Meldung, keinen Serverfehler.
 * Läuft nur mit TEST_DATABASE_URL; eigene Datenbank <name>_angaben.
 */
import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Principal } from './auth/access.ts';

const url = process.env.TEST_DATABASE_URL;
const T = '00000000-0000-0000-0000-000000000001';
const ABT = '00000000-0000-0000-0000-0000000000a1';
const IDA = '00000000-0000-0000-0000-0000000000c1';
const FREMD = '00000000-0000-4000-8000-0000000000ab';
const KAPUTT = ['', 'kaputt', '0'.repeat(36), `${FREMD}x`];
const ida = {
	personId: IDA,
	tenantId: T,
	roles: [{ role: 'system_admin', tenantId: null, unitId: null }]
} as unknown as Principal;

describe.skipIf(!url)('Ungültige Angaben', () => {
	beforeAll(async () => {
		const { freshDatabase, migrateWithRetry } = await import('./db/test-db.ts');
		process.env.DATABASE_URL = await freshDatabase(url as string, 'angaben');
		process.env.APP_DATABASE_PASSWORD ??= 'test-app-passwort';
		const { db } = await import('./db/index.ts');
		const { runMigrations } = await import('./db/migrate.ts');
		await migrateWithRetry(() => runMigrations());
		await db.execute(
			sql`insert into tenants (id, name, short_name, is_main) values (${T}, 'Haus A', 'HA', true)`
		);
		await db.execute(sql`insert into persons (id, tenant_id, email, display_name, auth_source)
			values (${IDA}, ${T}, 'ida@haus-a.test', 'Ida', 'local')`);
		await db.execute(sql`insert into units (id, tenant_id, name, slug, type)
			values (${ABT}, ${T}, 'Abteilung A', 'abteilung-a', 'abteilung')`);
	});

	it('Team einer Abteilung: unbrauchbare Person', async () => {
		const { removeMember, setMemberRights, UnitError } = await import('./units.ts');
		for (const id of KAPUTT) {
			await expect(removeMember(ida, ABT, id, '192.0.2.1')).rejects.toThrow(UnitError);
			await expect(
				setMemberRights(
					ida,
					ABT,
					id,
					{} as unknown as Parameters<typeof setMemberRights>[3],
					'192.0.2.1'
				)
			).rejects.toThrow(UnitError);
		}
	});

	it('Mandanten-Admin entfernen: unbrauchbare Person', async () => {
		const { removeAdmin, TenantError } = await import('./tenants.ts');
		for (const id of KAPUTT)
			await expect(removeAdmin(ida, T, id, '192.0.2.1')).rejects.toThrow(TenantError);
	});

	it('Standort anlegen: Mandant fehlt oder gibt es nicht', async () => {
		const { createLocation, CanteenError } = await import('./canteen.ts');
		const angaben = { name: 'Haus A', address: 'Beispielweg 1' };
		for (const tenantId of [...KAPUTT, FREMD])
			await expect(createLocation(ida, { ...angaben, tenantId }, '192.0.2.1')).rejects.toThrow(
				CanteenError
			);
		await expect(
			createLocation(ida, { ...angaben, tenantId: T }, '192.0.2.1')
		).resolves.toBeTruthy();
	});

	it('Seite pflegen: unlesbare Daten', async () => {
		const { HUB_LISTEN, hubDatenLesen } = await import('./hub-pflege.ts');
		const { HubError } = await import('./hubs.ts');
		for (const roh of [
			'',
			'kaputt',
			'null',
			'5',
			'"text"',
			'{}',
			'[]',
			'{"links":[],"dokumente":"x"}'
		])
			expect(() => hubDatenLesen(roh), roh).toThrow(HubError);
		expect(() => hubDatenLesen('{"links":[],"dokumente":[]}', HUB_LISTEN)).toThrow(HubError);
		expect(
			hubDatenLesen('{"links":[null,5],"dokumente":[],"team":[null],"termine":"x","hinweis":null}')
		).toMatchObject({ links: [], team: [], termine: [] });
	});
});
