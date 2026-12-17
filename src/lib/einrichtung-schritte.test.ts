import { describe, expect, it } from 'vitest';
import { einrichtungsSchritte, fortschritt, naechsterOffener } from './einrichtung-schritte.ts';
import type { Pruefpunkt } from './startklar.ts';

const punkte: Pruefpunkt[] = [
	{
		id: 'mail',
		titel: 'E-Mail',
		stufe: 'warnung',
		text: 'fehlt',
		link: '/verwaltung/benachrichtigungen'
	},
	{ id: 'origin', titel: 'Adresse', stufe: 'ok', text: 'https://intranet.example.org' },
	{ id: 'sicherung', titel: 'Sicherung', stufe: 'fehler', text: 'nicht eingerichtet' }
];
const leer = { abteilungen: 0, standorte: 0, mandanten: 1, neuigkeiten: 0 };

describe('geführte Einrichtung', () => {
	it('Technik in der Reihenfolge der Inbetriebnahme, danach Inhalte', () => {
		const s = einrichtungsSchritte(punkte, leer);
		expect(s.map((x) => x.id)).toEqual([
			'origin',
			'mail',
			'sicherung',
			'abteilungen',
			'standorte',
			'mandanten',
			'neuigkeiten'
		]);
	});
	it('springt zum ersten offenen Schritt und zählt den Fortschritt', () => {
		const s = einrichtungsSchritte(punkte, leer);
		expect(naechsterOffener(s)).toBe(1);
		expect(fortschritt(s)).toEqual({ gesamt: 7, erledigt: 2, offen: 5 });
	});
	it('erledigte Schritte haben keine Aufgabe; „Weitere Mandanten“ ist nie offen', () => {
		const s = einrichtungsSchritte(punkte, {
			abteilungen: 2,
			standorte: 1,
			mandanten: 1,
			neuigkeiten: 3
		});
		expect(s.find((x) => x.id === 'origin')?.aufgabe).toBeUndefined();
		expect(s.find((x) => x.id === 'mail')?.aufgabe).toContain('Test-E-Mail');
		expect(s.find((x) => x.id === 'mandanten')?.stufe).toBe('info');
		expect(s.find((x) => x.id === 'abteilungen')?.stufe).toBe('ok');
	});
	it('alles erledigt: zeigt den letzten Schritt', () => {
		const s = einrichtungsSchritte([punkte[1]], {
			abteilungen: 1,
			standorte: 1,
			mandanten: 2,
			neuigkeiten: 1
		});
		expect(naechsterOffener(s)).toBe(s.length - 1);
		expect(fortschritt(s).offen).toBe(0);
	});
});
