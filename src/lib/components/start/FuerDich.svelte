<script lang="ts">
	/**
	 * „Für dich“: Neuigkeiten und die übrigen Karten in der eingestellten Reihenfolge.
	 * PC: Neuigkeiten links, übrige Karten rechts. Handy: ein Bereich zur Zeit, mit Reitern.
	 */
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import HubsKarte from './HubsKarte.svelte';
	import NeuigkeitenKarte from './NeuigkeitenKarte.svelte';
	import SpeiseplanKarte from './SpeiseplanKarte.svelte';
	import TermineKarte from './TermineKarte.svelte';
	import UmfragenKarte from './UmfragenKarte.svelte';
	import type { Beitrag, Kantine, Karte, OffeneUmfrage, Termine } from './typen.ts';

	let {
		karten,
		daten,
		gewaehlt = $bindable()
	}: {
		/** Sichtbare Karten ohne die Pläne */
		karten: Karte[];
		daten: {
			neuigkeiten: Beitrag[];
			hubBeitraege: Beitrag[];
			umfragen: OffeneUmfrage[];
			termine: Termine;
			kantinen: Kantine[];
			/** Letzter Besuch der Neuigkeiten */
			neuSeit: Date | null;
		};
		/** Handy: gewählter Bereich; liegt in der Seite und übersteht so das Anpassen */
		gewaehlt: string | null;
	} = $props();

	const mitNeuigkeiten = $derived(karten.some((k) => k.id === 'neuigkeiten'));
	const leer: Record<string, boolean> = $derived({
		hubs: daten.hubBeitraege.length === 0,
		termine: daten.termine.items.length === 0,
		speiseplan: daten.kantinen.length === 0,
		umfragen: daten.umfragen.length === 0
	});
	/** PC: leere Karten rechts sind ausgeblendet; sind alle leer, steht dort „So geht es los“ */
	const uebrige = $derived(karten.filter((k) => k.id !== 'neuigkeiten'));
	const seiteLeer = $derived(uebrige.length > 0 && uebrige.every((k) => leer[k.id]));

	/** Ungelesen: nach dem letzten Besuch der Neuigkeiten erschienen */
	const ungelesen = (n: Beitrag) =>
		daten.neuSeit !== null && new Date(n.publishAt).getTime() > new Date(daten.neuSeit).getTime();
	const neuZahl = $derived(daten.neuigkeiten.filter(ungelesen).length);

	// Handy: ein Bereich zur Zeit
	const tab = $derived(
		gewaehlt && karten.some((k) => k.id === gewaehlt) ? gewaehlt : (karten[0]?.id ?? '')
	);
	const KURZ: Record<string, string> = {
		neuigkeiten: 'Neues',
		hubs: 'Hubs',
		termine: 'Termine',
		speiseplan: 'Kantine',
		umfragen: 'Umfragen'
	};
	const SYMBOL: Record<string, string> = {
		neuigkeiten: 'M4 5h12v14h-10a2 2 0 0 1 -2 -2zM16 9h4v8a2 2 0 0 1 -2 2M8 9h4M8 13h4',
		hubs: 'M12 3l8 4.5v9l-8 4.5l-8 -4.5v-9zM12 12l8 -4.5M12 12v9M12 12l-8 -4.5',
		termine:
			'M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2zM16 3v4M8 3v4M4 11h16',
		speiseplan: 'M4 3v8a2 2 0 0 0 2 2h2a2 2 0 0 0 2 -2v-8M7 3v18M17 3c-2 2 -3 5 -3 8h3v10',
		umfragen: 'M4 20h16M7 16v-4M12 16v-9M17 16v-6'
	};
</script>

<section class="fuerdich" class:ohne-neues={!mitNeuigkeiten} aria-labelledby="fuerdich-h">
	<h2 id="fuerdich-h" class="nur-handy">Für dich</h2>
	{#if karten.length > 1}
		<div class="bereiche nur-handy" role="tablist" aria-label="Für dich">
			{#each karten as k (k.id)}
				<button
					type="button"
					role="tab"
					id="tab-{k.id}"
					aria-selected={tab === k.id}
					aria-controls="bereich-{k.id}"
					onclick={() => (gewaehlt = k.id)}
				>
					<span class="bereichssymbol" aria-hidden="true">
						<Icon d={SYMBOL[k.id]} size={20} stroke={2} />
						{#if k.id === 'neuigkeiten' && neuZahl}<span class="zahl">{neuZahl}</span>{/if}
					</span>
					<span>{KURZ[k.id]}</span>
					{#if k.id === 'neuigkeiten' && neuZahl}<span class="sr-only">
							, {neuZahl} neu
						</span>{/if}
				</button>
			{/each}
		</div>
	{/if}
	{#each karten as k (k.id)}
		{@const aus = tab !== k.id}
		{#if k.id === 'neuigkeiten'}
			<NeuigkeitenKarte beitraege={daten.neuigkeiten} {ungelesen} {neuZahl} {aus} />
		{:else if k.id === 'hubs'}
			<HubsKarte beitraege={daten.hubBeitraege} {aus} />
		{:else if k.id === 'umfragen'}
			<UmfragenKarte umfragen={daten.umfragen} {aus} />
		{:else if k.id === 'termine'}
			<TermineKarte termine={daten.termine} {aus} />
		{:else if k.id === 'speiseplan'}
			<SpeiseplanKarte kantinen={daten.kantinen} {aus} />
		{/if}
	{/each}
	{#if seiteLeer}
		<section class="karte block losgehts nur-pc" aria-labelledby="los-h">
			<h2 id="los-h">So geht es los</h2>
			<p class="hinweis">Hier erscheinen Hubs, Termine und die Kantine, sobald es etwas gibt.</p>
			<ul class="loslinks">
				<li><a href={resolve('/(app)/hubs')}>Hubs entdecken und abonnieren</a></li>
				<li><a href={resolve('/(app)/konto/standorte')}>Deine Kantine wählen</a></li>
				<li><a href={resolve('/(app)/kalender')}>Zum Kalender</a></li>
			</ul>
		</section>
	{/if}
</section>

<style>
	h2 {
		margin: 0;
		font-size: 18px;
	}
	.fuerdich {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
		gap: 16px;
		align-items: start;
	}
	.fuerdich.ohne-neues {
		grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
	}
	.fuerdich > :global(.neuigkeiten) {
		grid-column: 1;
		grid-row: 1 / span 4;
	}
	.fuerdich:not(.ohne-neues) > :global(.seite),
	.fuerdich:not(.ohne-neues) .losgehts {
		grid-column: 2;
	}
	.nur-handy {
		display: none;
	}
	.losgehts {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.loslinks {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.loslinks a {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0 12px;
		border-radius: 10px;
		background: var(--bg);
		color: var(--tx);
		font-weight: 600;
		text-decoration: none;
	}

	@media (max-width: 599px) {
		.fuerdich {
			order: 2;
		}
		.fuerdich,
		.fuerdich.ohne-neues {
			display: flex;
			flex-direction: column;
			align-items: stretch;
			gap: 8px;
			padding: 14px 12px;
			border: 1px solid var(--bd);
			border-radius: var(--radius);
			background: var(--sf);
		}
		.nur-handy {
			display: block;
		}
		.nur-pc {
			display: none;
		}
		.bereiche.nur-handy {
			display: grid;
			grid-auto-flow: column;
			grid-auto-columns: minmax(0, 1fr);
			gap: 4px;
			padding: 4px;
			border-radius: 14px;
			background: var(--bg);
		}
		.bereiche button {
			position: relative;
			min-height: 56px;
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 4px;
			border: 0;
			border-radius: 10px;
			background: transparent;
			color: var(--mu);
			font: inherit;
			font-size: 12px;
			font-weight: 600;
			cursor: pointer;
		}
		.bereiche button[aria-selected='true'] {
			background: var(--sf);
			color: var(--ac);
			box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
		}
		.bereichssymbol {
			position: relative;
			display: flex;
		}
		.zahl {
			position: absolute;
			top: -6px;
			right: -12px;
			min-width: 16px;
			height: 16px;
			padding: 0 4px;
			box-sizing: border-box;
			border-radius: 999px;
			background: var(--fill);
			color: #fff;
			font-size: 10px;
			font-weight: 700;
			display: flex;
			align-items: center;
			justify-content: center;
		}
	}
</style>
