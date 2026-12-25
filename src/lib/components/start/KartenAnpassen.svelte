<script lang="ts">
	/**
	 * „Startseite anpassen“: Karten ein- und ausblenden, sortieren, speichern oder
	 * auf den Standard zurücksetzen. Gespeichert werden auch die Favoriten, die
	 * die Person zugleich in Favoriten.svelte sortiert.
	 */
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import MitFrage from '#lib/components/MitFrage.svelte';
	import { moveItem } from '#lib/home.ts';
	import type { Favorit, Karte } from './typen.ts';
	import Werkzeugknopf from './Werkzeugknopf.svelte';

	let {
		karten = $bindable(),
		favoriten,
		eigeneEinstellung,
		onfertig
	}: {
		karten: Karte[];
		favoriten: Favorit[];
		/** Es gibt eine eigene Anordnung, die sich zurücksetzen lässt */
		eigeneEinstellung: boolean;
		/** Gespeichert, zurückgesetzt oder abgebrochen */
		onfertig: () => void;
	} = $props();

	const nachSpeichern: SubmitFunction =
		() =>
		async ({ update }) => {
			await update();
			onfertig();
		};
</script>

<section class="karte bearbeiten" aria-labelledby="karten-h">
	<h2 id="karten-h">Karten</h2>
	{#if karten.length === 0}
		<p class="hinweis">Weitere Karten kommen dazu, sobald es die Funktionen gibt.</p>
	{:else}
		<ul class="kartenliste">
			{#each karten as k, i (k.id)}
				<li>
					<label class="schalter">
						<input type="checkbox" role="switch" bind:checked={k.visible} />
						{k.label}
					</label>
					<span class="werkzeuge">
						<Werkzeugknopf
							zeichen="↑"
							label="{k.label} nach oben"
							disabled={i === 0}
							onclick={() => (karten = moveItem(karten, i, -1))}
						/>
						<Werkzeugknopf
							zeichen="↓"
							label="{k.label} nach unten"
							disabled={i === karten.length - 1}
							onclick={() => (karten = moveItem(karten, i, 1))}
						/>
					</span>
				</li>
			{/each}
		</ul>
	{/if}
	<div class="aktionen">
		<form method="POST" action="?/speichern" use:enhance={nachSpeichern}>
			<input type="hidden" name="reihenfolge" value={JSON.stringify(karten.map((k) => k.id))} />
			<input
				type="hidden"
				name="ausgeblendet"
				value={JSON.stringify(karten.filter((k) => !k.visible).map((k) => k.id))}
			/>
			<input type="hidden" name="favoriten" value={JSON.stringify(favoriten.map((f) => f.key))} />
			<button class="knopf" type="submit">Fertig</button>
		</form>
		<button type="button" class="knopf zweit" onclick={onfertig}> Abbrechen </button>
		{#if eigeneEinstellung}
			<MitFrage
				action="?/zuruecksetzen"
				knopf="Auf Standard zurücksetzen"
				enhance={nachSpeichern}
				frage={{
					titel: 'Startseite zurücksetzen?',
					text: 'Deine Anordnung der Startseite wird durch die Voreinstellung ersetzt.',
					ja: 'Zurücksetzen'
				}}
			/>
		{/if}
	</div>
</section>

<style>
	h2 {
		margin: 0;
		font-size: 18px;
	}
	.kartenliste {
		list-style: none;
		margin: 0 0 12px;
		padding: 0;
		display: grid;
		gap: 8px;
	}
	.kartenliste li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}
	.werkzeuge {
		display: flex;
		gap: 4px;
	}
	.schalter {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
	}
	.schalter input {
		width: 20px;
		height: 20px;
		accent-color: var(--fill);
	}
	.aktionen {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
	}
	@media (max-width: 599px) {
		.bearbeiten {
			order: 1;
		}
	}
</style>
