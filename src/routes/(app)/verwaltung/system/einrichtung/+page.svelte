<script lang="ts">
	/* eslint-disable svelte/no-navigation-without-resolve -- feste Pfade aus einrichtung-schritte.ts */
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';

	let { data } = $props();
	const s = $derived(data.schritte[data.nr]);
	const f = $derived(data.fortschritt);
	const WORT = { ok: 'Erledigt', warnung: 'Offen', fehler: 'Fehler', info: 'Freiwillig' } as const;
	const ZEICHEN = { ok: '✓', warnung: '!', fehler: '×', info: 'i' } as const;
	let prueft = $state(false);
	async function pruefen() {
		prueft = true;
		await invalidateAll();
		prueft = false;
	}
</script>

<svelte:head><title>Einrichtung · Intranet</title></svelte:head>

<div class="stapel">
	<a class="zurueck" href={resolve('/(app)/verwaltung/system')}>← System</a>
	<div>
		<h1>Einrichtung</h1>
		<p class="hinweis" role="status">
			{#if f.offen === 0}
				Alles eingerichtet. Du kannst die Schritte jederzeit wieder ansehen.
			{:else}
				{f.erledigt} von {f.gesamt} Schritten erledigt.
			{/if}
		</p>
	</div>
	<progress max={f.gesamt} value={f.erledigt} aria-label="Fortschritt der Einrichtung"></progress>

	<section class="karte stapel schritt" aria-labelledby="h-schritt">
		<p class="hinweis nr">Schritt {data.nr + 1} von {data.schritte.length}</p>
		<h2 id="h-schritt">{s.titel}</h2>
		<p class={['stand', s.stufe]}>
			<span class="zeichen" aria-hidden="true">{ZEICHEN[s.stufe]}</span>
			<strong>{WORT[s.stufe]}</strong>
		</p>
		<p>{s.text}</p>
		{#if s.aufgabe && s.aufgabe !== s.text}
			<p><strong>So geht es:</strong> {s.aufgabe}</p>
		{/if}
		<div class="reihe">
			{#if s.link}<a class="knopf" href={s.link}>{s.linkText ?? 'Einstellen'}</a>{/if}
			<button class="knopf zweit" type="button" onclick={pruefen} disabled={prueft}>
				{prueft ? 'Prüfe …' : 'Erneut prüfen'}
			</button>
		</div>
	</section>

	<nav class="reihe weiter" aria-label="Schritte">
		{#if data.nr > 0}
			<a class="knopf zweit" href="?schritt={data.nr}">Zurück</a>
		{/if}
		{#if data.nr < data.schritte.length - 1}
			<a class="knopf zweit" href="?schritt={data.nr + 2}">
				{s.stufe === 'ok' || s.stufe === 'info' ? 'Weiter' : 'Später, weiter'}
			</a>
		{:else}
			<a class="knopf zweit" href={resolve('/(app)/verwaltung/system')}>Fertig</a>
		{/if}
	</nav>

	<details class="karte">
		<summary>Alle Schritte</summary>
		<ol class="alle">
			{#each data.schritte as x, i (x.id)}
				<li>
					<a href="?schritt={i + 1}" aria-current={i === data.nr ? 'step' : undefined}>
						<span class={['zeichen', x.stufe]} aria-hidden="true">{ZEICHEN[x.stufe]}</span>
						<span>{x.titel}</span>
						<span class="sr-only">: {WORT[x.stufe]}</span>
					</a>
				</li>
			{/each}
		</ol>
	</details>
</div>

<style>
	progress {
		width: 100%;
		height: 10px;
		accent-color: var(--fill);
	}
	.nr {
		margin: 0;
	}
	.schritt p {
		margin: 0;
	}
	.stand {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.zeichen {
		display: inline-grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		font-weight: 700;
		font-size: 14px;
		background: var(--tint);
		color: var(--tx);
	}
	.fehler .zeichen,
	.zeichen.fehler {
		background: var(--err-bg);
		color: var(--err-tx, var(--tx));
	}
	.reihe {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.weiter {
		justify-content: space-between;
	}
	summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		cursor: pointer;
		font-weight: 600;
	}
	.alle {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.alle a {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		color: var(--tx);
		text-decoration: none;
	}
	.alle a[aria-current='step'] {
		font-weight: 700;
	}
</style>
