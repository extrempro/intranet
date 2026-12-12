<script lang="ts">
	/** Ansicht als … (Kap. 14): Band oben auf jeder Seite, solange die Ansicht läuft. */
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { restMinuten } from '#lib/ansicht.ts';
	import Icon from './Icon.svelte';

	let { name, bis, hoehe = $bindable(0) }: { name: string; bis: Date; hoehe?: number } = $props();

	let jetzt = $state(Date.now());
	const rest = $derived(restMinuten(bis, jetzt));

	$effect(() => {
		const t = setInterval(() => {
			jetzt = Date.now();
			// Abgelaufen: Seite neu laden, der Server beendet die Ansicht
			if (bis.getTime() <= jetzt) void invalidateAll();
		}, 15_000);
		return () => clearInterval(t);
	});

	const AUGE =
		'M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0M21 12c-2.4 4 -5.4 6 -9 6c-3.6 0 -6.6 -2 -9 -6c2.4 -4 5.4 -6 9 -6c3.6 0 6.6 2 9 6';
</script>

<div class="band" role="region" aria-label="Ansicht als {name}" bind:clientHeight={hoehe}>
	<Icon d={AUGE} size={20} stroke={2} />
	<p>
		Du siehst das Intranet als <strong>{name}</strong>
		<span class="zusatz">· nur lesen · noch {rest} Min</span>
	</p>
	<form method="POST" action="/ansicht?/beenden" use:enhance>
		<button class="knopf">Beenden</button>
	</form>
</div>

<style>
	.band {
		position: sticky;
		top: 0;
		z-index: 31;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 12px;
		padding: max(6px, env(safe-area-inset-top)) 12px 6px;
		background: var(--warn-bg);
		color: var(--warn-tx);
		border-bottom: 2px solid var(--warn-bd);
	}
	p {
		flex: 1 1 200px;
		margin: 0;
	}
	.zusatz {
		white-space: nowrap;
	}
	.knopf {
		min-height: 40px;
		padding: 6px 14px;
	}
</style>
