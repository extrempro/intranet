/** Antwort mit einer gespeicherten Datei; die Rechte prüft der Aufrufer vorher. */
import type { readStored } from './store.ts';
import { contentDisposition, INLINE } from './types.ts';

type Datei = NonNullable<Awaited<ReturnType<typeof readStored>>>;

export function dateiAntwort(file: Datei, download = false): Response {
	const inline = INLINE.has(file.kind) && !download;
	return new Response(new Uint8Array(file.data), {
		headers: {
			'Content-Type': file.mime,
			'Content-Length': String(file.data.length),
			'Content-Disposition': contentDisposition(file.name, inline),
			'Cache-Control': 'private, no-store',
			'X-Content-Type-Options': 'nosniff',
			'Cross-Origin-Resource-Policy': 'same-origin',
			// Bilder wie fremde Dokumente behandeln. PDFs nicht: Chrome blockiert
			// seinen PDF-Viewer in einer Sandbox; Office geht ohnehin als Download.
			...(file.kind === 'pdf'
				? { 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'self'" }
				: {
						'Content-Security-Policy':
							"sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
					})
		}
	});
}
