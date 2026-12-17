import { describe, expect, it } from 'vitest';
import { pruefeEnv } from '../../scripts/env-pruefen.mjs';

const pruefe = (t: string) => pruefeEnv(t);
const KEY = Buffer.from(Array.from({ length: 32 }, (_, i) => (i * 37 + 11) % 256)).toString(
	'base64'
);
const gut = [
	'ORIGIN=https://intranet.haus-a.test',
	'INTRANET_VERSION=0.50.0',
	'POSTGRES_PASSWORD=' + '0123456789abcdef'.repeat(3),
	'APP_DATABASE_PASSWORD=' + 'fedcba9876543210'.repeat(3),
	`ENCRYPTION_KEY=${KEY}`,
	'ENTRA_TENANT_ID=11111111-1111-4111-8111-111111111111',
	'ENTRA_CLIENT_ID=22222222-2222-4222-8222-222222222222',
	'ENTRA_CLIENT_SECRET=testwert',
	'ENTRA_ACCESS_GROUP_ID=33333333-3333-4333-8333-333333333333',
	'SMTP_HOST=mail.example.net',
	'MAIL_FROM=intranet@example.net',
	'ADDRESS_HEADER=X-Forwarded-For',
	'XFF_DEPTH=1',
	'BACKUP_AGE_RECIPIENTS=age1' + 'q'.repeat(58)
];
const mit = (...zeilen: string[]) => {
	const namen = new Set(zeilen.map((z) => z.split('=')[0]));
	return [...gut.filter((z) => !namen.has(z.split('=')[0])), ...zeilen].join('\n');
};
const fehler = (t: string) =>
	pruefe(t)
		.filter((b) => b.stufe === 'fehler')
		.map((b) => b.name);

describe('Prüfung der .env', () => {
	it('saubere Datei: keine Auffälligkeiten', () => {
		expect(pruefe(gut.join('\n'))).toEqual([]);
	});
	it('Platzhalter und fehlende Pflichtwerte', () => {
		expect(fehler(mit('POSTGRES_PASSWORD=bitte-ein-langes-zufaelliges-passwort'))).toContain(
			'POSTGRES_PASSWORD'
		);
		expect(fehler(mit('ENCRYPTION_KEY='))).toContain('ENCRYPTION_KEY');
		expect(fehler(mit('ORIGIN=https://intranet.example.org'))).toContain('ORIGIN');
		expect(fehler(mit('ORIGIN=http://intranet.haus-a.test'))).toContain('ORIGIN');
		expect(fehler(mit('ORIGIN=https://intranet.haus-a.test/pfad'))).toContain('ORIGIN');
		expect(fehler(mit('ORIGIN=https://a b'))).toContain('ORIGIN');
		expect(fehler(mit('ORIGIN=https://myexample.community.test'))).toEqual([]);
		expect(fehler(mit('INTRANET_VERSION=../../x:latest'))).toContain('INTRANET_VERSION');
		expect(
			fehler(
				mit(
					'DATABASE_URL=postgres://intranet:bitte-ein-langes-zufaelliges-passwort@db:5432/intranet'
				)
			)
		).toContain('DATABASE_URL');
	});
	it('$ im Wert stört Docker Compose, außer in einfachen Anführungszeichen', () => {
		const pw = 'x'.repeat(12) + '$' + 'y'.repeat(14);
		expect(fehler(mit(`POSTGRES_PASSWORD=${pw}`))).toContain('POSTGRES_PASSWORD');
		expect(fehler(mit(`ENTRA_CLIENT_SECRET='ab$cd'`))).toEqual([]);
	});
	it('Passwörter: Länge, störende Zeichen, Gleichheit', () => {
		expect(fehler(mit('POSTGRES_PASSWORD=kurz'))).toContain('POSTGRES_PASSWORD');
		expect(fehler(mit('POSTGRES_PASSWORD=' + 'a'.repeat(30) + '@b'))).toContain(
			'POSTGRES_PASSWORD'
		);
		expect(fehler(mit('APP_DATABASE_PASSWORD=' + '0123456789ABCDEF'.repeat(3)))).toContain(
			'APP_DATABASE_PASSWORD'
		);
		expect(fehler(mit('POSTGRES_PASSWORD=' + 'a'.repeat(24)))).toContain('POSTGRES_PASSWORD');
		expect(fehler(mit('STATUS_TOKEN=' + 'a'.repeat(32)))).toContain('STATUS_TOKEN');
	});
	it('Schlüssel, Entra, SMTP, Sicherung', () => {
		expect(fehler(mit('ENCRYPTION_KEY=zukurz'))).toContain('ENCRYPTION_KEY');
		expect(fehler(mit('ENCRYPTION_KEY=' + 'A'.repeat(43) + '='))).toContain('ENCRYPTION_KEY');
		expect(fehler(mit(`ENCRYPTION_KEY=!!${KEY}??`))).toContain('ENCRYPTION_KEY');
		expect(fehler(mit('ENTRA_CLIENT_SECRET='))).toContain('ENTRA_*');
		expect(fehler(mit('ENTRA_TENANT_ID=keine-id'))).toContain('ENTRA_TENANT_ID');
		expect(fehler(mit('SMTP_SECURITY=ssl'))).toContain('SMTP_SECURITY');
		expect(fehler(mit('MAIL_FROM='))).toContain('MAIL_FROM');
		expect(fehler(mit('BACKUP_AGE_RECIPIENTS=AGE-SECRET-KEY-1ABC'))).toContain(
			'BACKUP_AGE_RECIPIENTS'
		);
	});
	it('gibt nie einen Wert aus', () => {
		const geheim = 'Sehr$Geheim-' + 'z'.repeat(8);
		const text = JSON.stringify(
			pruefe(mit(`POSTGRES_PASSWORD=${geheim}`, 'ENCRYPTION_KEY=abc123geheim'))
		);
		expect(text).not.toContain(geheim);
		expect(text).not.toContain('abc123geheim');
		// Verrutschter Wert links vom Gleichheitszeichen: nur die Zeilennummer
		const verrutscht = JSON.stringify(pruefe(gut.join('\n') + '\nSup3rGeheim=rest$x'));
		expect(verrutscht).not.toContain('Sup3rGeheim');
		expect(verrutscht).toContain('Zeile 15');
	});
});
