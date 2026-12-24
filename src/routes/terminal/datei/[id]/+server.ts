import { error } from '@sveltejs/kit';
import { dateiAntwort } from '#lib/server/files/antwort.ts';
import { ohneMetadaten } from '#lib/server/files/metadaten.ts';
import { readStored } from '#lib/server/files/store.ts';
import { terminalDateiErlaubt } from '#lib/server/terminals.ts';
import type { RequestHandler } from './$types';

/** Bilder und PDFs freigegebener Inhalte, nur für gekoppelte Infoterminals (Kap. 8.18). */
export const GET: RequestHandler = async ({ locals, params }) => {
	const file =
		locals.terminal && (await terminalDateiErlaubt(locals.terminal, params.id))
			? await readStored(params.id)
			: null;
	if (!file) error(404, 'Diese Datei gibt es nicht oder nicht mehr.');
	// Gäste bekommen weder Metadaten der Bilder noch den ursprünglichen Dateinamen
	const data = file.kind === 'pdf' ? file.data : ohneMetadaten(file.data, file.kind);
	if (!data) error(404, 'Diese Datei gibt es nicht oder nicht mehr.');
	return dateiAntwort({ ...file, data, name: `inhalt.${file.kind}` });
};
