<script lang="ts">
	/** Speiseplan und Öffnung der gewählten Kantinen. */
	import { resolve } from '$app/paths';
	import { closureRange, closureTitle } from '#lib/canteen.ts';
	import Bereichskarte from './Bereichskarte.svelte';
	import type { Kantine } from './typen.ts';

	let { kantinen, aus }: { kantinen: Kantine[]; aus: boolean } = $props();
</script>

<Bereichskarte
	id="speiseplan"
	titel="Speiseplan"
	link={{ href: resolve('/(app)/speiseplan'), text: 'Öffnen' }}
	{aus}
	leer={kantinen.length === 0}
>
	{#if kantinen.length === 0}
		<p class="hinweis">
			Wähl unter <a href={resolve('/(app)/konto/standorte')}>Meine Standorte</a> deine Kantine aus.
		</p>
	{:else}
		{#each kantinen as kt (kt.id)}
			<div class="kantine">
				<span class="pdf" aria-hidden="true">PDF</span>
				<span class="was">
					<strong>{kt.name}</strong>
					<span class="meta">
						{kt.current ? kt.current.title : 'Noch kein Speiseplan für diese Woche'}
					</span>
				</span>
				<span class="schild" class:rand={!kt.status.open} class:zu={kt.activeClosure}>
					{kt.activeClosure ? closureTitle(kt.activeClosure) : kt.status.text}
				</span>
			</div>
			{#each kt.announced as c (c.id)}
				<p class="demnaechst">
					<strong>Demnächst geschlossen:</strong>
					{closureRange(c)}
				</p>
			{/each}
		{/each}
	{/if}
</Bereichskarte>

<style>
	.kantine {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.pdf {
		flex: none;
		width: 40px;
		height: 48px;
		border-radius: 6px;
		border: 1px solid var(--bd);
		background: var(--bg);
		display: flex;
		align-items: flex-end;
		justify-content: center;
		padding-bottom: 6px;
		box-sizing: border-box;
		font-size: 10px;
		font-weight: 700;
		color: var(--err-tx);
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
	.schild.zu {
		background: #fcebeb;
		color: #b42318;
	}
	.demnaechst {
		margin: 0;
		padding: 8px 12px;
		border-radius: 10px;
		background: var(--tint);
		font-size: 14px;
	}
</style>
