// Wertet den ZAP-Bericht aus (DAST in der CI): schlägt fehl, wenn der Bericht
// die Testinstanz nicht enthält, und bei jedem Fund ab Risiko „Low“, der nicht
// unten mit Grund ausgenommen ist.
// Aufruf: node zap/auswerten.mjs <bericht.json>
import { readFileSync } from 'node:fs';

const ZIEL = 'http://localhost:3999';
const STATISCH = /^http:\/\/localhost:3999\/(_app\/|icons\/|favicon\.svg$|manifest\.webmanifest$)/;

/**
 * Bewusst ausgenommene Funde (alertRef → Grund und welche Adressen), siehe
 * docs/sicherheit.md. Gilt nur, wenn alle Fundstellen passen.
 */
const AUSGENOMMEN = {
	10202: {
		grund: 'CSRF-Schutz über die Origin-Prüfung von SvelteKit, nicht über Tokens',
		passt: () => true
	},
	'10055-6': {
		grund: "CSP style-src 'unsafe-inline' bewusst akzeptiert (P2)",
		passt: () => true
	},
	10021: {
		grund: 'nosniff fehlt nur an statischen Dateien des Builds; am Reverse Proxy setzen',
		passt: (uri) => STATISCH.test(uri)
	}
};

const bericht = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const sites = (bericht.site ?? []).filter((s) => String(s['@name']).startsWith(ZIEL));
if (!sites.length) {
	console.log(`::error::Bericht enthält ${ZIEL} nicht – Scan ist nicht gelaufen`);
	process.exit(1);
}

const funde = [];
for (const site of sites) {
	for (const a of site.alerts ?? []) {
		if (Number(a.riskcode) < 1) continue;
		const zeile = `${a.riskdesc} · ${a.alertRef ?? a.pluginid} · ${a.name} · ${a.count}× · z. B. ${a.instances?.[0]?.uri ?? ''}`;
		const aus = AUSGENOMMEN[a.alertRef ?? a.pluginid];
		if (aus && (a.instances ?? []).every((i) => aus.passt(i.uri))) {
			console.log(`ausgenommen: ${zeile} – ${aus.grund}`);
			continue;
		}
		funde.push(zeile);
	}
}

if (funde.length) {
	console.log('\nFunde:');
	for (const f of funde) console.log(`::error::${f}`);
	process.exit(1);
}
console.log('\nKeine Funde ab Risiko „Low“ außer den ausgenommenen.');
