<script lang="ts">
	/** Favoriten als Kacheln; beim Anpassen der Startseite sortieren und entfernen. */
	import Icon from '#lib/components/Icon.svelte';
	import Info from '#lib/components/Info.svelte';
	import { FAVORITES_MAX, moveItem } from '#lib/home.ts';
	import type { Favorit } from './typen.ts';
	import Werkzeugknopf from './Werkzeugknopf.svelte';

	let {
		favoriten = $bindable(),
		bearbeiten,
		hinten
	}: {
		favoriten: Favorit[];
		bearbeiten: boolean;
		/** Leerer Bereich: steht auch auf dem Handy hinter dem Inhalt */
		hinten: boolean;
	} = $props();
</script>

<section class="favoritenbereich" class:hinten aria-labelledby="fav-h" data-tour="favoriten">
	<h2 id="fav-h">
		Favoriten
		<Info
			thema="Favoriten"
			text="Tippe auf einer Seite auf den Stern ☆, um sie hier anzuheften. Mit „Startseite anpassen“ sortierst oder entfernst du sie."
		/>
	</h2>
	{#if favoriten.length === 0}
		<p class="hinweis">
			Noch keine Favoriten. Tippe auf einer Seite auf den Stern ☆, um sie hier anzuzeigen.
		</p>
	{:else}
		<ul class="favoriten" class:bearbeiten>
			{#each favoriten as f, i (f.key)}
				<li class="karte fav">
					{#if bearbeiten}
						<span class="fav-inhalt"><Icon d={f.icon} /><strong>{f.label}</strong></span>
						<span class="werkzeuge">
							<Werkzeugknopf
								zeichen="←"
								label="{f.label} nach links"
								disabled={i === 0}
								onclick={() => (favoriten = moveItem(favoriten, i, -1))}
							/>
							<Werkzeugknopf
								zeichen="→"
								label="{f.label} nach rechts"
								disabled={i === favoriten.length - 1}
								onclick={() => (favoriten = moveItem(favoriten, i, 1))}
							/>
							<Werkzeugknopf
								zeichen="×"
								label="{f.label} entfernen"
								onclick={() => (favoriten = favoriten.filter((x) => x.key !== f.key))}
							/>
						</span>
					{:else}
						<!-- href stammt aus der festen Zielliste auf dem Server -->
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
						<a class="fav-inhalt" href={f.href} title={f.beschreibung || undefined}>
							<span class="fav-symbol"><Icon d={f.icon} size={20} stroke={1.8} /></span>
							<strong>{f.label}</strong>
						</a>
					{/if}
				</li>
			{/each}
		</ul>
		<span class="zaehlung">{favoriten.length} von {FAVORITES_MAX} Favoriten</span>
	{/if}
</section>

<style>
	.favoritenbereich {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 0;
		font-size: 18px;
	}
	.favoriten {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
		gap: 10px;
	}
	/* Beim Anpassen breiter: Platz für drei Knöpfe zu 44 px nebeneinander */
	.favoriten.bearbeiten {
		grid-template-columns: repeat(auto-fill, minmax(min(152px, 100%), 1fr));
	}
	.fav {
		padding: 0;
		min-height: 88px;
		display: flex;
		flex-direction: column;
	}
	.fav-inhalt {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 12px 8px;
		color: var(--tx);
		text-align: center;
		text-decoration: none;
		border-radius: var(--radius);
	}
	.fav-symbol {
		display: inline-grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 12px;
		background: var(--tint);
		color: var(--ac);
	}
	.fav-inhalt strong {
		font-weight: 600;
		font-size: 13px;
		line-height: 1.25;
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	a.fav-inhalt:hover {
		box-shadow: 0 6px 20px rgb(0 0 0 / 0.08);
	}
	.zaehlung {
		font-size: 13px;
		color: var(--mu);
	}
	.werkzeuge {
		display: flex;
		gap: 4px;
		justify-content: center;
		padding: 0 4px 4px;
	}

	@media (max-width: 599px) {
		.favoritenbereich {
			order: 1;
		}
		.favoritenbereich.hinten {
			order: 3;
		}
		.favoriten {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: 8px;
		}
		.fav {
			min-height: 84px;
		}
		.fav-inhalt {
			padding: 10px 4px;
			gap: 6px;
		}
		.fav-symbol {
			width: 36px;
			height: 36px;
		}
		.fav-inhalt strong {
			font-size: 12px;
		}
	}
</style>
