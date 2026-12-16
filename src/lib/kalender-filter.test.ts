import { describe, expect, it } from 'vitest';
import { filterZiel } from './kalender-filter.ts';

describe('filterZiel', () => {
	it('ohne Einschränkung: keine Quelle in der Adresse', () => {
		expect(filterZiel('', ['einheit', 'hub'])).toBe('/kalender');
		expect(filterZiel('', [])).toBe('/kalender');
	});
	it('eine Quelle wird gesetzt, eine alte ersetzt', () => {
		expect(filterZiel('?quelle=einheit', ['hub'])).toBe('/kalender?quelle=hub');
	});
	it('Ansicht, Monat, Tag und Suche bleiben', () => {
		expect(filterZiel('?ansicht=monat&monat=2026-12&tag=2026-12-17&q=probe', ['hub'])).toBe(
			'/kalender?ansicht=monat&monat=2026-12&tag=2026-12-17&q=probe&quelle=hub'
		);
	});
	it('unbekannte Quellen und fremde Parameter fallen weg', () => {
		expect(filterZiel('?x=1&ziel=//evil.example', ['hub', 'fremd'])).toBe('/kalender?quelle=hub');
	});
	it('nimmt nur Suchparameter, nie einen Pfad oder eine fremde Adresse', () => {
		expect(filterZiel('//evil.example', ['hub'])).toBe('/kalender?quelle=hub');
		expect(filterZiel('https://evil.example/?q=1', [])).toBe('/kalender');
	});
});
