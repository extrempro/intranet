import { ZONE } from './news.ts';

/** Uhrzeit für das Ende der Ansicht als … (Kap. 14) */
export function uhrzeit(d: Date): string {
	return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: ZONE });
}

/** Restliche Minuten, aufgerundet, nie unter 0 */
export function restMinuten(bis: Date, jetzt = Date.now()): number {
	return Math.max(0, Math.ceil((bis.getTime() - jetzt) / 60_000));
}
