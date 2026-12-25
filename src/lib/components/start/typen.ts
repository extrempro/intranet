/** Daten der Startseite, wie sie src/routes/(app)/+page.server.ts liefert (nur Typen). */
import type { canteenCards } from '#lib/server/canteen.ts';
import type { todayAndTomorrow } from '#lib/server/calendar.ts';
import type { NewsItem, urgentForBanner } from '#lib/server/news.ts';
import type { latestPlans } from '#lib/server/plans.ts';
import type { offeneUmfragen } from '#lib/server/umfragen.ts';

type Ergebnis<F extends (...args: never[]) => Promise<unknown>> = Awaited<ReturnType<F>>;

export type Beitrag = NewsItem;
export type DringendeMeldung = Ergebnis<typeof urgentForBanner>[number];
export type Kantine = Ergebnis<typeof canteenCards>[number];
export type Plan = Ergebnis<typeof latestPlans>[number];
export type OffeneUmfrage = Ergebnis<typeof offeneUmfragen>[number];
export type Termine = Ergebnis<typeof todayAndTomorrow>;

/** Karte der Startseite: Reihenfolge und Sichtbarkeit stellt die Person ein */
export interface Karte {
	id: string;
	label: string;
	visible: boolean;
}

export interface Favorit {
	key: string;
	label: string;
	beschreibung: string | null;
	href: string;
	icon: string;
}
