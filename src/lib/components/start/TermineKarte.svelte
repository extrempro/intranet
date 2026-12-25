<script lang="ts">
	/** Termine von heute und morgen. */
	import { resolve } from '$app/paths';
	import { timeLabel } from '#lib/calendar.ts';
	import Bereichskarte from './Bereichskarte.svelte';
	import type { Termine } from './typen.ts';

	let { termine, aus }: { termine: Termine; aus: boolean } = $props();
</script>

<Bereichskarte
	id="termine"
	titel="Heute und morgen"
	link={{ href: resolve('/(app)/kalender'), text: 'Kalender' }}
	{aus}
	leer={termine.items.length === 0}
>
	{#if termine.items.length === 0}
		<p class="hinweis">Heute und morgen stehen keine Termine an.</p>
	{:else}
		<ul class="zeilen">
			{#each termine.items as t (t.id)}
				<li class="termin">
					<span class="wann">
						{t.date === termine.today ? 'Heute' : 'Morgen'}
						{timeLabel(t)}
					</span>
					<span
						class="balken"
						class:quelle-einheit={!t.isHub}
						class:fremd={!t.own}
						aria-hidden="true"
					></span>
					<span class="was">
						<a class="dehnen titellink" href={resolve('/(app)/kalender/[id]', { id: t.id })}>
							{t.title}
						</a>
						<span class="meta">
							{[t.unitName, t.place].filter(Boolean).join(' · ')}
						</span>
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</Bereichskarte>

<style>
	.zeilen {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.termin {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 0;
		border-top: 1px solid var(--bd);
	}
	.dehnen::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.titellink {
		font-weight: 600;
	}
	.wann {
		flex: none;
		width: 84px;
		font-size: 13px;
		font-weight: 700;
	}
	.balken {
		flex: none;
		width: 4px;
		align-self: stretch;
		border-radius: 4px;
		background: var(--fill);
	}
	.balken.fremd {
		background: var(--mu);
	}
	.was {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.meta {
		font-size: 13px;
		color: var(--mu);
	}
</style>
