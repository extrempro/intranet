<script lang="ts">
	import { enhance } from '$app/forms';
	import Info from '#lib/components/Info.svelte';
	import MitFrage from '#lib/components/MitFrage.svelte';
	import { formatWhen } from '#lib/news.ts';

	let { data, form } = $props();
	let anlegen = $state(false);
	let mandant = $state('');
	const gewaehlt = $derived(mandant || data.mandanten[0]?.id);
	const standorte = $derived(data.standorte.filter((s) => s.tenantId === gewaehlt));
</script>

<svelte:head><title>Infoterminals · Verwaltung · Intranet</title></svelte:head>

<div class="stapel">
	<div class="kopfzeile">
		<h1>Infoterminals</h1>
		{#if !anlegen}
			<button class="knopf" type="button" onclick={() => (anlegen = true)}>
				Infoterminal anlegen
			</button>
		{/if}
	</div>
	<p class="hinweis">
		Geräte, die ohne Anmeldung Speiseplan, Öffnungszeiten und Inhalte mit dem Haken „Am Infoterminal
		zeigen“ anzeigen, auch für Gäste. Für alles andere führt ein QR-Code auf das eigene Handy.
	</p>

	{#if form && 'fehler' in form && form.fehler}
		<p class="meldung fehler" role="alert">{form.fehler}</p>
	{/if}
	{#if form && 'entfernt' in form}
		<p class="meldung" role="status">„{form.entfernt}“ ist entfernt und zeigt nichts mehr an.</p>
	{/if}
	{#if form && 'kopplung' in form && form.kopplung}
		<section class="karte stapel" aria-labelledby="h-code">
			<h2 id="h-code">Code für „{form.kopplung.name}“</h2>
			<p class="code" role="status">{form.kopplung.code}</p>
			<p>
				Öffne am Gerät <strong>{data.adresse}</strong> und gib den Code ein. Er gilt einmal und 60 Minuten.
				Danach wird er nicht mehr angezeigt.
			</p>
		</section>
	{/if}

	{#if anlegen}
		<form
			method="POST"
			action="?/anlegen"
			class="karte felder"
			use:enhance={() =>
				async ({ update, result }) => {
					await update({ reset: false });
					if (result.type === 'success') anlegen = false;
				}}
		>
			<h2>Neues Infoterminal</h2>
			{#if data.mandanten.length > 1}
				<label class="feld">
					<span>Mandant</span>
					<select
						name="mandant"
						value={gewaehlt}
						onchange={(e) => (mandant = e.currentTarget.value)}
					>
						{#each data.mandanten as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
					</select>
				</label>
			{:else}
				<input type="hidden" name="mandant" value={gewaehlt} />
			{/if}
			<label class="feld">
				<span>Name</span>
				<input name="name" required maxlength="80" placeholder="z. B. Eingang Haus A" />
			</label>
			<label class="feld">
				<span>
					Standort <span class="optional">(optional)</span>
					<Info
						thema="Standort"
						text="Das Terminal zeigt Speiseplan und Öffnungszeiten dieses Standorts. Ohne Standort entfällt der Bereich."
					/>
				</span>
				<select name="standort">
					<option value="">Ohne Speiseplan</option>
					{#each standorte as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
				</select>
			</label>
			<div class="aktionen">
				<button class="knopf" type="submit">Anlegen und Code zeigen</button>
				<button class="knopf zweit" type="button" onclick={() => (anlegen = false)}>
					Abbrechen
				</button>
			</div>
		</form>
	{/if}

	{#if data.geraete.length === 0}
		<p class="hinweis">Noch keine Infoterminals.</p>
	{:else}
		<ul class="liste karte">
			{#each data.geraete as g (g.id)}
				<li>
					<span class="wer">
						<strong>{g.name}</strong>
						<span class="hinweis">
							{g.tenantName} · {g.locationName ?? 'ohne Speiseplan'} ·
							{#if g.pairedAt}
								gekoppelt{#if g.lastSeenAt}, zuletzt aktiv {formatWhen(g.lastSeenAt)}{/if}
							{:else}
								noch nicht gekoppelt
							{/if}
							{#if g.codeOffen}&nbsp;· Code offen{/if}
						</span>
					</span>
					<span class="aktionen">
						<form method="POST" action="?/code" use:enhance>
							<input type="hidden" name="id" value={g.id} />
							<button class="knopf zweit" type="submit" aria-label="Neuer Code für {g.name}">
								Neuer Code
							</button>
						</form>
						<MitFrage
							action="?/entfernen"
							enhance
							knopf="Entfernen"
							knopfKlasse="knopf zweit"
							knopfLabel="{g.name} entfernen"
							frage={{
								titel: `„${g.name}“ entfernen?`,
								text: 'Das Gerät zeigt sofort nichts mehr an und muss neu gekoppelt werden.',
								ja: 'Entfernen',
								gefahr: true
							}}
						>
							{#snippet felder()}<input type="hidden" name="id" value={g.id} />{/snippet}
						</MitFrage>
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.kopfzeile {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}
	h1,
	h2,
	p {
		margin: 0;
	}
	h2 {
		font-size: 1.1rem;
	}
	.optional {
		font-weight: 400;
		color: var(--mu);
	}
	.code {
		font-size: 2rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		overflow-wrap: anywhere;
	}
	.aktionen {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	.liste {
		list-style: none;
		margin: 0;
	}
	.liste li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		padding: 12px 0;
	}
	.liste li + li {
		border-top: 1px solid var(--bd);
	}
	.wer {
		display: flex;
		flex-direction: column;
		flex: 1 1 260px;
	}
</style>
