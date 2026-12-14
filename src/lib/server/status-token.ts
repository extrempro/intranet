/**
 * Token für /status (Monitor, z. B. Zabbix). Nur über die Umgebungsvariable
 * STATUS_TOKEN; ohne Token (oder zu kurz) ist /status ausgeschaltet.
 */
import { createHash, timingSafeEqual } from 'node:crypto';

export const MIN_LAENGE = 32;

export function statusToken(): string | null {
	const t = process.env.STATUS_TOKEN?.trim();
	return t && t.length >= MIN_LAENGE ? t : null;
}

const hash = (v: string) => createHash('sha256').update(v, 'utf8').digest();

/** Vergleich in konstanter Zeit (über den Hash, damit die Länge nichts verrät) */
export function tokenPasst(header: string | null, soll: string): boolean {
	const m = /^Bearer ([\x21-\x7e]{1,512})$/.exec(header ?? '');
	if (!m) return false;
	return timingSafeEqual(hash(m[1]), hash(soll));
}
