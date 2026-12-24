<script lang="ts">
	import { resolve } from '$app/paths';
	import { animierteBilder } from '#lib/animiert.ts';
	import QrHandy from '#lib/components/QrHandy.svelte';
	import { formatWhen } from '#lib/news.ts';

	let { data } = $props();
	const b = $derived(data.beitrag);
</script>

<svelte:head><title>{b.title} · Infoterminal</title></svelte:head>

<div class="stapel lesen">
	<h1>{b.title}</h1>
	<p class="hinweis">{b.unitName} · {formatWhen(b.publishAt)}</p>
	<!-- Inhalt ist serverseitig bereinigt (terminalHtml in src/lib/server/html.ts) -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	<div use:animierteBilder class="karte text">{@html b.html}</div>
	{#each b.bilder as bild, i (bild.id)}
		<img
			class="bild"
			src={resolve('/terminal/datei/[id]', { id: bild.id })}
			alt={bild.text ?? `Bild ${i + 1} von ${b.bilder.length} zu ${b.title}`}
		/>
	{/each}
	<QrHandy svg={data.qr} text="Diesen Beitrag am Handy öffnen, mit Links und Anhängen" />
</div>

<style>
	.lesen {
		max-width: 56rem;
	}
	h1,
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.bild {
		max-width: 100%;
		height: auto;
		border-radius: var(--radius);
	}
</style>
