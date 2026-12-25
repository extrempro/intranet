<script lang="ts">
	/** Neue Beiträge aus den abonnierten Hubs. */
	import { resolve } from '$app/paths';
	import { formatDay } from '#lib/news.ts';
	import Bereichskarte from './Bereichskarte.svelte';
	import type { Beitrag } from './typen.ts';

	let { beitraege, aus }: { beitraege: Beitrag[]; aus: boolean } = $props();
</script>

<Bereichskarte
	id="hubs"
	titel="Neu in deinen Hubs"
	link={{ href: resolve('/(app)/aus-den-hubs'), text: 'Alle' }}
	{aus}
	leer={beitraege.length === 0}
>
	{#if beitraege.length === 0}
		<p class="hinweis">
			Keine neuen Beiträge. <a href={resolve('/(app)/hubs')}>Hubs entdecken</a>
		</p>
	{:else}
		<ul class="zeilen">
			{#each beitraege as n (n.id)}
				<li class="kurz">
					<span class="hubname">{n.sender.name}</span>
					<a class="dehnen titellink" href={resolve('/(app)/neuigkeiten/[id]', { id: n.id })}>
						{n.title}
					</a>
					<span class="meta">{formatDay(n.publishAt)}</span>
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
	.kurz {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0 -6px;
		padding: 8px 6px 6px;
		border-top: 1px solid var(--bd);
		border-radius: 10px;
	}
	.kurz:hover {
		background: var(--bg);
	}
	.dehnen::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.titellink {
		font-weight: 600;
	}
	.hubname {
		font-size: 12px;
		font-weight: 600;
		color: var(--ac);
	}
	.meta {
		font-size: 13px;
		color: var(--mu);
	}
</style>
