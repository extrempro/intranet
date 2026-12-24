<script lang="ts">
	/* eslint-disable svelte/no-navigation-without-resolve -- nur Suchparameter der eigenen Seite */
	import { resolve } from '$app/paths';
	import PdfAnsicht from '#lib/components/PdfAnsicht.svelte';
	import { closureRange, closureTitle, hoursSummary } from '#lib/canteen.ts';
	import { formatRange } from '#lib/plans.ts';

	let { data } = $props();
	const k = $derived(data.kantine);
</script>

<svelte:head><title>Speiseplan · Infoterminal</title></svelte:head>

<div class="stapel">
	<h1>{k.name}</h1>
	<section class="karte" aria-label="Öffnungszeiten">
		{#if k.activeClosure}
			<p><strong>{closureTitle(k.activeClosure)}</strong> · {closureRange(k.activeClosure)}</p>
		{:else}
			<p><strong>{k.closedToday ? 'Heute geschlossen' : k.status.text}</strong></p>
		{/if}
		{#each k.announced as c (c.id)}
			<p>Demnächst geschlossen: {closureRange(c)}</p>
		{/each}
		<dl>
			{#each hoursSummary(k.hours) as z (z.days)}<dt>{z.days}</dt>
				<dd>{z.time}</dd>{/each}
		</dl>
		{#if k.place}<p>{k.place}</p>{/if}
	</section>

	{#if k.speiseplaene.length > 1}
		<nav class="wahl" aria-label="Speisepläne">
			{#each k.speiseplaene as m (m.id)}
				<a
					class="knopf zweit gross"
					href="?plan={m.id}"
					aria-current={m.id === data.plan?.id ? 'true' : undefined}
				>
					{m.title}
				</a>
			{/each}
		</nav>
	{/if}
	{#if data.plan}
		<h2>{data.plan.title} · {formatRange(data.plan.validFrom, data.plan.validUntil)}</h2>
		{#key data.plan.fileId}
			<PdfAnsicht
				src={resolve('/terminal/datei/[id]', { id: data.plan.fileId })}
				titel={data.plan.title}
				terminal
			/>
		{/key}
	{:else}
		<p class="meldung" role="status">Gerade liegt kein Speiseplan vor.</p>
	{/if}
</div>

<style>
	h1,
	h2,
	p {
		margin: 0;
	}
	section {
		display: grid;
		gap: 8px;
	}
	dl {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 4px 20px;
		margin: 0;
	}
	dd {
		margin: 0;
	}
	.wahl {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}
	.wahl [aria-current] {
		border-color: var(--ac);
		border-width: 2px;
	}
</style>
