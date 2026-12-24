<script lang="ts">
	/** QR-Code am Infoterminal (Kap. 8.18): öffnet den Inhalt nach Anmeldung am eigenen Handy. */
	let { svg, text }: { svg: string; text: string } = $props();
</script>

<aside class="karte qr-karte" aria-label="Am Handy öffnen">
	<div class="qr" role="img" aria-label="QR-Code: {text}">
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- SVG vom Server, enthält nur die eigene Adresse -->
		{@html svg}
	</div>
	<div>
		<strong>Für Beschäftigte</strong>
		<p>{text}</p>
		<p class="hinweis">
			Scannen und am eigenen Handy anmelden. Hier am Gerät meldest du dich nie an.
		</p>
	</div>
</aside>

<style>
	.qr-karte {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 16px 24px;
	}
	.qr {
		flex: none;
		width: 180px;
		height: 180px;
		background: #fff;
		border-radius: 8px;
		overflow: hidden;
	}
	.qr :global(svg) {
		display: block;
		width: 100%;
		height: 100%;
	}
	.qr-karte > div:last-child {
		flex: 1 1 220px;
	}
	p {
		margin: 4px 0 0;
	}
</style>
