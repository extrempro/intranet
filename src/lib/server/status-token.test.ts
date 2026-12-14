import { afterEach, describe, expect, it } from 'vitest';
import { statusToken, tokenPasst } from './status-token.ts';

const T = 'a'.repeat(40);

describe('statusToken', () => {
	afterEach(() => {
		delete process.env.STATUS_TOKEN;
	});
	it('fehlt oder zu kurz: aus', () => {
		expect(statusToken()).toBeNull();
		process.env.STATUS_TOKEN = 'kurz';
		expect(statusToken()).toBeNull();
		process.env.STATUS_TOKEN = '   ';
		expect(statusToken()).toBeNull();
	});
	it('lang genug: an', () => {
		process.env.STATUS_TOKEN = ` ${T} `;
		expect(statusToken()).toBe(T);
	});
});

describe('tokenPasst', () => {
	it('nur „Bearer <Token>“ genau', () => {
		expect(tokenPasst(`Bearer ${T}`, T)).toBe(true);
		expect(tokenPasst(null, T)).toBe(false);
		expect(tokenPasst('', T)).toBe(false);
		expect(tokenPasst(T, T)).toBe(false);
		expect(tokenPasst(`bearer ${T}`, T)).toBe(false);
		expect(tokenPasst(`Bearer ${T}x`, T)).toBe(false);
		expect(tokenPasst(`Bearer ${T.slice(1)}`, T)).toBe(false);
		expect(tokenPasst(`Bearer  ${T}`, T)).toBe(false);
		expect(tokenPasst(`Bearer ${T}\n`, T)).toBe(false);
		expect(tokenPasst(`Basic ${T}`, T)).toBe(false);
		expect(tokenPasst(`Bearer ${'b'.repeat(600)}`, T)).toBe(false);
	});
});
