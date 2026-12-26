<script lang="ts">
	import MitFrage from '#lib/components/MitFrage.svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import RolleWaehlen from '#lib/components/RolleWaehlen.svelte';
	import { formatWhen } from '#lib/news.ts';

	let { data, form } = $props();
	const x = $derived(data.person);
</script>

<svelte:head><title>{x.name} · Benutzer · Verwaltung · Intranet</title></svelte:head>

<div class="stapel seite">
	<a class="zurueck" href={resolve('/(app)/verwaltung/benutzer')}>← Benutzer und Rollen</a>
	<h1>{x.name}</h1>
	<p class="hinweis">
		{x.email} · {x.tenantName} · {x.authSource === 'entra'
			? 'Anmeldung mit Microsoft'
			: 'Lokales Konto'}
		{#if x.lastLoginAt}
			&nbsp;· zuletzt angemeldet {formatWhen(x.lastLoginAt)}{/if}
	</p>
	{#if x.status === 'disabled'}<p class="meldung fehler">Dieses Konto ist gesperrt.</p>{/if}
	{#if x.hidden}<p class="meldung warnung">
			Ausgeblendet: Das Konto erscheint für andere nicht in Personen, Suche und Teams.
		</p>{/if}
	{#if x.einladungOffen && x.status !== 'disabled'}<p class="meldung">
			Die Einladung ist noch nicht angenommen.
		</p>{/if}

	{#if form?.fehler}<p class="meldung fehler" role="alert">{form.fehler}</p>{/if}
	{#if form?.gespeichert}<p class="meldung" role="status">Gespeichert.</p>{/if}
	{#if form && 'zurueckgesetzt' in form}
		<p class="meldung" class:warnung={form.mailFehlt} role="status">{form.zurueckgesetzt}</p>
	{/if}

	<section class="karte stapel" aria-labelledby="h-rollen">
		<h2 id="h-rollen">Rollen</h2>
		{#if x.roles.length === 0}
			<p class="hinweis">Keine Rollen. Lesen dürfen alle angemeldeten Personen.</p>
		{:else}
			<ul class="liste">
				{#each x.roles as r (r.id)}
					<li>
						<span><strong>{r.roleLabel}</strong> · {r.scopeText}</span>
						{#if r.source === 'entra'}
							<span class="schild rand">aus Entra-Gruppe</span>
						{:else if r.mayRevoke}
							<MitFrage
								action="?/entziehen"
								enhance
								knopf="Entziehen"
								knopfLabel="{r.roleLabel} entziehen"
								frage={{
									titel: `Rolle „${r.roleLabel}“ entziehen?`,
									text: `${r.scopeText}. Die Person verliert die Rechte sofort.`,
									ja: 'Entziehen',
									gefahr: true
								}}
							>
								{#snippet felder()}<input type="hidden" name="zuordnung" value={r.id} />{/snippet}
							</MitFrage>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		{#if x.roleOptions.length}
			<h3>Rolle vergeben</h3>
			<form method="POST" action="?/vergeben" class="felder" use:enhance>
				<RolleWaehlen
					rollen={x.roleOptions}
					mandanten={x.tenantOptions}
					einheiten={x.unitOptions}
				/>
				<button class="knopf" type="submit">Vergeben</button>
			</form>
		{/if}
		<p class="hinweis">
			Abteilungsverwaltung, Hub-Team und Schreibrechte vergibst du einfacher im Team der Einheit
			unter Abteilungen und Hubs. Rollen aus Entra-Gruppen ändern sich bei der nächsten Anmeldung.
		</p>
	</section>

	<section class="karte stapel" aria-labelledby="h-sichtbar">
		<h2 id="h-sichtbar">Sichtbarkeit</h2>
		<p class="hinweis">
			Für Konten, die niemand finden soll, etwa Test- oder Funktionskonten. Ausgeblendet erscheint
			das Konto für andere nicht in der Personenliste, in der Suche, in Teams von Abteilungen und
			Hubs und bei Zuständigkeiten; die Profilseite ist für andere nicht erreichbar. Anmelden und
			alle Rechte bleiben, wie sie sind. Hier in der Verwaltung bleibt es sichtbar.
		</p>
		<form method="POST" action="?/ausblenden" use:enhance>
			<input type="hidden" name="wert" value={x.hidden ? 'aus' : 'an'} />
			<button class="knopf zweit" type="submit">
				{x.hidden ? 'Wieder anzeigen' : 'Für andere ausblenden'}
			</button>
		</form>
	</section>

	{#if data.ansicht}
		<section class="karte stapel" aria-labelledby="h-ansicht">
			<h2 id="h-ansicht">Rechte prüfen</h2>
			<p class="hinweis">
				Sieh das Intranet 30 Minuten lang mit den Rechten von {x.name}: dieselben Menüpunkte,
				Inhalte und Knöpfe, aber nur lesen. Nachrichten, Benachrichtigungen und Konto bleiben
				gesperrt, interne Inhalte der Abteilungen zeigen nur den Titel. {x.name} wird benachrichtigt.
			</p>
			{#if data.ansicht.grund}
				<p class="hinweis">{data.ansicht.grund}</p>
			{:else}
				<form method="POST" action="?/ansicht" use:enhance>
					<button class="knopf zweit" type="submit">Ansicht als {x.name}</button>
				</form>
			{/if}
		</section>
	{/if}

	{#if data.ansicht}
		<section class="karte stapel" aria-labelledby="h-auskunft">
			<h2 id="h-auskunft">Auskunft</h2>
			<p class="hinweis">
				Kopie aller Daten über {x.name} als ZIP, zum Beispiel für ein Auskunftsersuchen. Nach erneuter
				Anmeldung; der Export steht im Protokoll und {x.name} bekommt einen Hinweis.
			</p>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Download über einen Server-Endpunkt -->
			<a class="knopf zweit" href="/verwaltung/benutzer/{x.id}/daten" download>
				Daten herunterladen
			</a>
		</section>
	{/if}

	{#if data.zweiterFaktor}
		<section class="karte stapel" aria-labelledby="h-faktor">
			<h2 id="h-faktor">Zweiter Faktor</h2>
			<p class="hinweis">
				Wenn {x.name} App, Passkey und alle Wiederherstellungscodes verloren hat. Frag vorher nach, ob
				die Bitte wirklich von der Person kommt, am besten persönlich oder am Telefon. {x.name} bekommt
				eine E-Mail, legt ein neues Passwort fest und richtet den zweiten Faktor neu ein.
			</p>
			{#if data.zweiterFaktor.grund}
				<p class="hinweis">{data.zweiterFaktor.grund}</p>
			{:else}
				<MitFrage
					action="?/zweitenFaktorZuruecksetzen"
					enhance
					frage={{
						titel: 'Zweiten Faktor zurücksetzen?',
						text: 'App, Passkeys, Wiederherstellungscodes und das Passwort gelten sofort nicht mehr, alle Sitzungen enden.',
						ja: 'Zurücksetzen',
						gefahr: true
					}}
				>
					{#snippet ausloeser(klick: () => void)}
						<button class="knopf zweit" type="button" onclick={klick}>
							Zweiten Faktor zurücksetzen
						</button>
					{/snippet}
				</MitFrage>
			{/if}
		</section>
	{/if}

	{#if !x.ich}
		<section class="karte stapel" aria-labelledby="h-konto">
			<h2 id="h-konto">Konto</h2>
			{#if x.status === 'disabled'}
				<form method="POST" action="?/freigeben" use:enhance>
					<button class="knopf zweit" type="submit">Wieder freigeben</button>
				</form>
			{:else}
				<MitFrage
					action="?/sperren"
					enhance
					frage={{
						titel: 'Konto sperren?',
						text: 'Alle Sitzungen der Person enden sofort. Du kannst das Konto später wieder freigeben.',
						ja: 'Sperren',
						gefahr: true
					}}
				>
					{#snippet ausloeser(klick: () => void)}
						<button class="knopf zweit" type="button" onclick={klick}>Konto sperren</button>
					{/snippet}
				</MitFrage>
			{/if}
		</section>
	{/if}
</div>

<style>
	.seite {
		max-width: 46rem;
	}
	.zurueck {
		min-height: 44px;
		display: inline-flex;
		align-items: center;
	}
	h2,
	h3 {
		margin: 0;
	}
	h3 {
		font-size: 1rem;
		margin-top: 8px;
	}
	.liste {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.liste li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		min-height: 48px;
		border-bottom: 1px solid var(--bd);
	}
	.knopf {
		justify-self: start;
	}
</style>
