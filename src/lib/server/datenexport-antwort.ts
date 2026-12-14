/** Gemeinsame Antwort für den Datenexport (Konto und Verwaltung). */
export function zipAntwort(name: string, data: Uint8Array): Response {
	return new Response(Buffer.from(data), {
		headers: {
			'Content-Type': 'application/zip',
			'Content-Disposition': `attachment; filename="${name}"`,
			'Content-Length': String(data.length),
			'Cache-Control': 'private, no-store',
			'X-Content-Type-Options': 'nosniff'
		}
	});
}
