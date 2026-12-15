import { describe, expect, it, vi } from 'vitest';

// Nur die reinen Funktionen; Datenbank und Rechte werden hier nicht gebraucht
vi.mock('../db/index.ts', () => ({ db: {} }));
vi.mock('./access.ts', () => ({ isSystemAdmin: () => false, loadPrincipal: async () => null }));

const { gesperrtInAnsicht, routenPfad } = await import('./ansicht.ts');

describe('Ansicht als …: Sperre persönlicher Bereiche', () => {
	it('liest den Pfad der Route ohne Gruppen', () => {
		expect(routenPfad('/(app)/konto/daten/export')).toBe('/konto/daten/export');
		expect(routenPfad('/(app)/nachrichten/[id]')).toBe('/nachrichten/[id]');
		expect(routenPfad('/(app)')).toBe('/');
		expect(routenPfad(null)).toBe('/');
	});

	it('sperrt nach der getroffenen Route, auch bei kodierter Adresse', () => {
		// Die Adresse trifft dieselbe Route, sieht als Zeichenkette aber anders aus
		expect(gesperrtInAnsicht('/(app)/konto/sicherheit', '/%6bonto/sicherheit')).toBe(true);
		expect(gesperrtInAnsicht('/(app)/nachrichten/[id]', '/%6eachrichten/abc')).toBe(true);
		expect(gesperrtInAnsicht('/(app)/benachrichtigungen', '/%62enachrichtigungen')).toBe(true);
		expect(gesperrtInAnsicht('/(app)/entwuerfe', '/%65ntwuerfe')).toBe(true);
		expect(gesperrtInAnsicht('/(app)/push/abo', '/%70ush/abo')).toBe(true);
		expect(gesperrtInAnsicht('/(app)/rueckmeldung/neu', '/%72ueckmeldung/neu')).toBe(true);
	});

	it('sperrt auch ohne Route nach der Adresse (roh und dekodiert)', () => {
		expect(gesperrtInAnsicht(null, '/konto')).toBe(true);
		expect(gesperrtInAnsicht(null, '/%6bonto/daten')).toBe(true);
		expect(gesperrtInAnsicht(null, '/%4BONTO')).toBe(true);
		expect(gesperrtInAnsicht(null, '/konto/%E0%A4%A')).toBe(true);
	});

	it('lässt alles andere durch', () => {
		expect(gesperrtInAnsicht('/(app)/neuigkeiten/[id]', '/neuigkeiten/1')).toBe(false);
		expect(gesperrtInAnsicht('/(app)/kontoauszug', '/kontoauszug')).toBe(false);
		expect(gesperrtInAnsicht('/(app)', '/')).toBe(false);
		expect(gesperrtInAnsicht('/(app)/ansicht', '/ansicht')).toBe(false);
	});
});
