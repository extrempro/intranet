<script lang="ts">
	import { resolve } from '$app/paths';

	let { data } = $props();
</script>

<svelte:head><title>Meine Daten · Konto · Intranet</title></svelte:head>

<div class="stapel schmal">
	<a class="zurueck" href={resolve('/(app)/konto')}>← Konto</a>
	<h1>Meine Daten</h1>
	<section class="karte stapel" aria-labelledby="h-export">
		<h2 id="h-export">Kopie deiner Daten</h2>
		<p>
			Du bekommst alles, was das Intranet über dich speichert, als ZIP-Datei: Profil, Rollen und
			Mitgliedschaften, Einstellungen, Anmeldungen, Benachrichtigungen, deine Gespräche mit allen
			Nachrichten, was du angelegt hast, Reaktionen, Umfragen, Rückmeldungen, Entwürfe und dein
			Profilfoto.
		</p>
		<p class="hinweis">
			Die Daten liegen als JSON vor; das lässt sich mit einem Texteditor oder Browser öffnen und
			auch in andere Programme übernehmen. Nicht enthalten sind Passwort, Schlüssel und
			Zugangscodes. Der Export steht im Protokoll.
		</p>
		{#if data.bestaetigt}
			<div>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- Download über einen Server-Endpunkt -->
				<a class="knopf" href="/konto/daten/export" download>Daten herunterladen</a>
			</div>
		{:else}
			<p class="hinweis">Zum Schutz deiner Daten bestätigst du vorher kurz deine Anmeldung.</p>
			<div>
				<a class="knopf" href="{resolve('/(app)/bestaetigen')}?ziel=/konto/daten">
					Anmeldung bestätigen
				</a>
			</div>
		{/if}
	</section>
</div>

<style>
	.schmal {
		max-width: 720px;
	}
	h1 {
		margin: 0;
	}
	.zurueck {
		min-height: 44px;
		display: inline-flex;
		align-items: center;
	}
	h2 {
		margin: 0;
		font-size: 1.15rem;
	}
	p {
		margin: 0;
	}
</style>
