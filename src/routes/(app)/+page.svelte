<script lang="ts">
	/** Startseite: dringende Meldungen, Favoriten, Pläne und „Für dich“; lässt sich anpassen. */
	import { resolve } from '$app/paths';
	import AktuellePlaene from '#lib/components/start/AktuellePlaene.svelte';
	import DringendeMeldungen from '#lib/components/start/DringendeMeldungen.svelte';
	import Favoriten from '#lib/components/start/Favoriten.svelte';
	import FuerDich from '#lib/components/start/FuerDich.svelte';
	import KartenAnpassen from '#lib/components/start/KartenAnpassen.svelte';

	let { data, form } = $props();

	// Beim Anpassen arbeitet die Seite auf Kopien; gespeichert wird erst mit „Fertig“
	let bearbeiten = $state(false);
	let karten = $state<typeof data.karten>([]);
	let favoriten = $state<typeof data.favoriten>([]);

	function starten() {
		karten = structuredClone(data.karten);
		favoriten = structuredClone(data.favoriten);
		bearbeiten = true;
	}

	/** Handy: gewählter Bereich in „Für dich“ */
	let bereich = $state<string | null>(null);

	const sichtbareKarten = $derived(data.karten.filter((k) => k.visible));
	const zeigePlaene = $derived(!bearbeiten && sichtbareKarten.some((k) => k.id === 'plaene'));
	/** „Für dich“: alle sichtbaren Karten außer den Plänen; Umfragen nur, wenn welche offen sind */
	const fuerDich = $derived(
		sichtbareKarten.filter(
			(k) => k.id !== 'plaene' && (k.id !== 'umfragen' || data.umfragen.length > 0)
		)
	);
	const favLeer = $derived(!bearbeiten && data.favoriten.length === 0);
	const planLeer = $derived(data.plaene.length === 0);
</script>

{#snippet favoritenBereich()}
	<!-- Eine Instanz für Ansicht und Anpassen, damit beim Umschalten nichts zuklappt oder springt -->
	<Favoriten
		bind:favoriten={() => (bearbeiten ? favoriten : data.favoriten), (neu) => (favoriten = neu)}
		{bearbeiten}
		hinten={favLeer}
	/>
{/snippet}

<svelte:head><title>Start · Intranet</title></svelte:head>

<div class="start">
	<div class="kopfzeile">
		<div>
			<h1>{data.gruss}</h1>
			<p class="unterzeile">{data.ich.mandant} · {data.datum}</p>
		</div>
		{#if !bearbeiten}
			<button type="button" class="knopf zweit klein anpassen-oben" onclick={starten}>
				Startseite anpassen
			</button>
		{/if}
	</div>

	{#if data.einrichten}
		<p class="meldung warnung einrichten">
			<span>Das Intranet ist noch nicht fertig eingerichtet.</span>
			<a class="knopf klein" href={resolve('/(app)/verwaltung/system/einrichtung')}>
				Einrichtung fortsetzen
			</a>
		</p>
	{/if}
	{#if form?.gespeichert}<p class="meldung" role="status">Deine Startseite ist gespeichert.</p>{/if}
	{#if form?.zurueckgesetzt}<p class="meldung" role="status">
			Die Startseite ist auf den Standard zurückgesetzt.
		</p>{/if}
	{#if form?.fehler}<p class="meldung fehler" role="alert">{form.fehler}</p>{/if}

	<!-- Dringende Meldungen stehen immer oben (Kap. 8.2) -->
	{#if data.dringend.length}<DringendeMeldungen meldungen={data.dringend} />{/if}

	<!-- Leere Bereiche stehen hinter dem Inhalt, damit Neuigkeiten zuerst zu sehen sind -->
	{#if !favLeer}{@render favoritenBereich()}{/if}

	{#if bearbeiten}
		<KartenAnpassen
			bind:karten
			{favoriten}
			eigeneEinstellung={data.eigeneEinstellung}
			onfertig={() => (bearbeiten = false)}
		/>
	{/if}

	{#if zeigePlaene && !planLeer}<AktuellePlaene plaene={data.plaene} />{/if}
	{#if !bearbeiten && fuerDich.length}<FuerDich
			karten={fuerDich}
			daten={data}
			bind:gewaehlt={bereich}
		/>{/if}

	{#if zeigePlaene && planLeer}<AktuellePlaene plaene={data.plaene} />{/if}
	{#if favLeer}{@render favoritenBereich()}{/if}
	{#if !bearbeiten}
		<!-- Handy: erst der Inhalt, das Anpassen steht am Ende -->
		<div class="anpassen-unten">
			<button type="button" class="knopf zweit klein" onclick={starten}>Startseite anpassen</button>
		</div>
	{/if}
</div>

<style>
	.start {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	.kopfzeile {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-start;
		gap: 8px 12px;
	}
	h1 {
		margin: 0;
	}
	.unterzeile {
		margin: 4px 0 0;
		color: var(--mu);
	}
	.klein {
		min-height: 40px;
		padding: 6px 14px;
		font-size: 14px;
	}
	.einrichten {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}
	.anpassen-unten {
		display: none;
	}

	@media (max-width: 599px) {
		.anpassen-oben {
			display: none;
		}
		.anpassen-unten {
			order: 4;
			display: flex;
			justify-content: center;
		}
	}
</style>
