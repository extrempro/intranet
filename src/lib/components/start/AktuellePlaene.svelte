<script lang="ts">
	/** Aktuelle Pläne als Kacheln mit Datum; ohne Pläne ein Hinweis. */
	import { resolve } from '$app/paths';
	import { formatRange } from '#lib/plans.ts';
	import type { Plan } from './typen.ts';

	let { plaene }: { plaene: Plan[] } = $props();
	const monat = new Intl.DateTimeFormat('de-DE', { month: 'short', timeZone: 'UTC' });
	const tagMonat = (iso: string) => {
		const d = new Date(`${iso}T12:00:00Z`);
		return { tag: d.getUTCDate(), monat: monat.format(d).replace('.', '') };
	};
</script>

<section class="plaene" class:hinten={plaene.length === 0} aria-labelledby="plaene-h">
	<div class="kartenkopf">
		<h2 id="plaene-h">Aktuelle Pläne</h2>
		<a class="aktionslink" href={resolve('/(app)/plaene')}>Alle Pläne</a>
	</div>
	{#if plaene.length === 0}
		<p class="hinweis leerhinweis">Sobald aktuelle Pläne veröffentlicht sind, stehen sie hier.</p>
	{:else}
		<ul class="planliste">
			{#each plaene as pl (pl.id)}
				{@const d = tagMonat(pl.validFrom)}
				<li>
					<a class="karte plankachel" href={resolve('/(app)/plaene/[id]', { id: pl.id })}>
						<span class="plandatum" aria-hidden="true"><strong>{d.tag}</strong>{d.monat}</span>
						<span class="was">
							<strong class="plantitel">{pl.title}</strong>
							<span class="meta">{formatRange(pl.validFrom, pl.validUntil)}</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	h2 {
		margin: 0;
		font-size: 18px;
	}
	.kartenkopf {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
	}
	.kartenkopf .aktionslink {
		min-height: 44px;
	}
	.plaene {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.planliste {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
		gap: 12px;
	}
	.plankachel {
		display: flex;
		align-items: center;
		gap: 14px;
		height: 100%;
		box-sizing: border-box;
		padding: 12px 16px;
		color: var(--tx);
		text-decoration: none;
	}
	.plankachel:hover {
		border-color: var(--ac);
	}
	.plandatum {
		flex: none;
		width: 48px;
		height: 52px;
		border-radius: 10px;
		background: var(--tint);
		color: var(--ac);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		font-size: 11px;
		font-weight: 700;
		line-height: 1.1;
	}
	.plandatum strong {
		font-size: 18px;
	}
	.was {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.plantitel {
		overflow-wrap: anywhere;
	}
	.meta {
		font-size: 13px;
		color: var(--mu);
	}
	.leerhinweis {
		margin: 0;
		padding: 12px 16px;
		border: 2px dashed var(--bd);
		border-radius: 14px;
	}

	/* Leere Bereiche bleiben auch auf dem Handy hinter dem Inhalt */
	@media (max-width: 599px) {
		.plaene.hinten {
			order: 3;
		}
		.planliste {
			grid-template-columns: minmax(0, 1fr);
			gap: 8px;
		}
		.plankachel {
			padding: 8px 12px;
		}
	}
</style>
