<script lang="ts">
	import { resolve } from '$app/paths';
	import PdfAnsicht from '#lib/components/PdfAnsicht.svelte';
	import QrHandy from '#lib/components/QrHandy.svelte';
	import { formatRange } from '#lib/plans.ts';

	let { data } = $props();
	const p = $derived(data.plan);
</script>

<svelte:head><title>{p.title} · Infoterminal</title></svelte:head>

<div class="stapel">
	<h1>{p.title}</h1>
	<p>Gültig {formatRange(p.validFrom, p.validUntil)}</p>
	{#key p.fileId}
		<PdfAnsicht src={resolve('/terminal/datei/[id]', { id: p.fileId })} titel={p.title} terminal />
	{/key}
	<QrHandy svg={data.qr} text="Diesen Plan am Handy öffnen" />
</div>

<style>
	h1,
	p {
		margin: 0;
	}
</style>
