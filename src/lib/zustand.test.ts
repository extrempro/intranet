import { describe, expect, it } from 'vitest';
import { bewerteZustand, meldung, stand, wechsel, type ZEingaben } from './zustand.ts';

const JETZT = Date.UTC(2026, 11, 14, 12, 0, 0);
const GB = 1024 ** 3;

function gut(extra: Partial<ZEingaben> = {}): ZEingaben {
	return {
		datenbank: true,
		migrationen: { vorhanden: 56, eingespielt: 56 },
		sicherung: {
			befunde: [],
			erfolgEpoch: JETZT / 1000 - 3 * 3600,
			speicher: { frei: 50 * GB, gesamt: 100 * GB }
		},
		speicherDateien: { frei: 40 * GB, gesamt: 100 * GB },
		abgleich: { eingerichtet: true, ok: true },
		aufgaben: [{ name: 'Aufräumen', ok: true }],
		...extra
	};
}

describe('bewerteZustand', () => {
	it('alles gut: ok, Werte gesetzt', () => {
		const z = bewerteZustand(gut(), '1.2.3', JETZT);
		expect(z.gesamt).toBe('ok');
		expect(z.schema).toBe(1);
		expect(z.version).toBe('1.2.3');
		expect(z.pruefungen.sicherung.wert).toBe(3);
		expect(z.pruefungen.speicher_dateien.wert).toBe(40);
		expect(z.pruefungen.speicher_sicherung.wert).toBe(50);
	});

	it('Datenbank weg: Fehler, abhängige Prüfungen unbekannt', () => {
		const z = bewerteZustand(gut({ datenbank: false, migrationen: null }), 'x', JETZT);
		expect(z.gesamt).toBe('fehler');
		expect(z.pruefungen.datenbank.stufe).toBe('fehler');
		expect(z.pruefungen.migrationen.stufe).toBe('fehler');
	});

	it('fehlende Migrationen sind ein Fehler', () => {
		const z = bewerteZustand(gut({ migrationen: { vorhanden: 56, eingespielt: 54 } }), 'x', JETZT);
		expect(z.pruefungen.migrationen).toMatchObject({ stufe: 'fehler', wert: 2 });
	});

	it('Speicher unter 10 % frei ist ein Fehler, genau 10 % nicht', () => {
		const knapp = bewerteZustand(
			gut({ speicherDateien: { frei: 9.9 * GB, gesamt: 100 * GB } }),
			'x',
			JETZT
		);
		expect(knapp.pruefungen.speicher_dateien.stufe).toBe('fehler');
		expect(knapp.gesamt).toBe('fehler');
		const grenze = bewerteZustand(
			gut({ speicherDateien: { frei: 10 * GB, gesamt: 100 * GB } }),
			'x',
			JETZT
		);
		expect(grenze.pruefungen.speicher_dateien.stufe).toBe('ok');
	});

	it('Befunde der Sicherung bestimmen die Stufe, Fehler vor Warnung', () => {
		const z = bewerteZustand(
			gut({
				sicherung: {
					befunde: [
						{ stufe: 'warnung', text: 'W.' },
						{ stufe: 'fehler', text: 'F.' }
					],
					erfolgEpoch: null,
					speicher: null
				}
			}),
			'x',
			JETZT
		);
		expect(z.pruefungen.sicherung).toMatchObject({ stufe: 'fehler', text: 'F.', wert: null });
		expect(z.pruefungen.speicher_sicherung.stufe).toBe('aus');
	});

	it('ohne Sicherung: Warnung, Speicher der Sicherung aus', () => {
		const z = bewerteZustand(gut({ sicherung: null }), 'x', JETZT);
		expect(z.pruefungen.sicherung.stufe).toBe('warnung');
		expect(z.pruefungen.speicher_sicherung.stufe).toBe('aus');
		expect(z.gesamt).toBe('warnung');
	});

	it('Abgleich: aus ohne Entra, Warnung bei Fehler', () => {
		expect(
			bewerteZustand(gut({ abgleich: { eingerichtet: false, ok: null } }), 'x', JETZT).pruefungen
				.abgleich.stufe
		).toBe('aus');
		expect(
			bewerteZustand(gut({ abgleich: { eingerichtet: true, ok: false } }), 'x', JETZT).pruefungen
				.abgleich.stufe
		).toBe('warnung');
	});

	it('fehlgeschlagene Hintergrundaufgaben sind eine Warnung', () => {
		const z = bewerteZustand(gut({ aufgaben: [{ name: 'Aufräumen', ok: false }] }), 'x', JETZT);
		expect(z.pruefungen.aufgaben).toMatchObject({ stufe: 'warnung', wert: 1 });
	});
});

describe('wechsel', () => {
	const ok = bewerteZustand(gut(), 'x', JETZT);
	const voll = bewerteZustand(
		gut({ speicherDateien: { frei: 1 * GB, gesamt: 100 * GB } }),
		'x',
		JETZT
	);

	it('erster Lauf ohne Probleme: nichts zu melden', () => {
		expect(wechsel({}, ok)).toEqual([]);
	});

	it('neues Problem: Alarm; gleiches Problem erneut: nichts', () => {
		const w = wechsel(stand(ok), voll);
		expect(w.map((x) => x.name)).toEqual(['speicher_dateien']);
		expect(meldung(w[0])).toMatch(/^Fehler: Speicher der Dateien\. Nur noch 1 % frei\.$/);
		expect(wechsel(stand(voll), voll)).toEqual([]);
	});

	it('behoben: Entwarnung', () => {
		const w = wechsel(stand(voll), ok);
		expect(w).toHaveLength(1);
		expect(meldung(w[0])).toBe('Entwarnung: Speicher der Dateien wieder in Ordnung.');
	});

	it('Wechsel zwischen ok und aus ist keine Meldung', () => {
		const aus = bewerteZustand(gut({ abgleich: { eingerichtet: false, ok: null } }), 'x', JETZT);
		expect(wechsel(stand(ok), aus)).toEqual([]);
	});
});
