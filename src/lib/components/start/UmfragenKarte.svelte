<script lang="ts">
	/** Umfragen, an denen die Person noch teilnehmen kann. */
	import { resolve } from '$app/paths';
	import { formatDay } from '#lib/news.ts';
	import Bereichskarte from './Bereichskarte.svelte';
	import type { OffeneUmfrage } from './typen.ts';

	let { umfragen, aus }: { umfragen: OffeneUmfrage[]; aus: boolean } = $props();
</script>

<Bereichskarte id="umfragen" titel="Offene Umfragen" {aus}>
	<ul class="zeilen">
		{#each umfragen as o (o.newsId)}
			<li class="kurz">
				<span class="hubname">{o.von}</span>
				<a
					class="dehnen titellink"
					href="{resolve('/(app)/neuigkeiten/[id]', { id: o.newsId })}#umfrage-titel"
				>
					{o.titel}
				</a>
				<span class="meta">
					{o.fragen === 1 ? '1 Frage' : `${o.fragen} Fragen`} · bis {formatDay(o.endsAt)}
				</span>
			</li>
		{/each}
	</ul>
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
