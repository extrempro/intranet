<script lang="ts">
	import QrHandy from '#lib/components/QrHandy.svelte';
	import { dayHeading, timeLabel } from '#lib/calendar.ts';

	let { data } = $props();
	const t = $derived(data.termin);
</script>

<svelte:head><title>{t.title} · Infoterminal</title></svelte:head>

<div class="stapel lesen">
	<h1>{t.title}</h1>
	<section class="karte" aria-label="Termin">
		<p><strong>{dayHeading(t.date, data.heute)} · {timeLabel(t)}</strong></p>
		{#if t.place}<p>Ort: {t.place}</p>{/if}
		{#if t.description}<p class="beschreibung">{t.description}</p>{/if}
		<p class="hinweis">{t.unitName}</p>
	</section>
	<QrHandy svg={data.qr} text="Diesen Termin am Handy öffnen" />
</div>

<style>
	.lesen {
		max-width: 56rem;
	}
	h1 {
		margin: 0;
	}
	section {
		display: grid;
		gap: 10px;
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.beschreibung {
		white-space: pre-line;
	}
</style>
