<script lang="ts">
	import { resolve } from '$app/paths';

	let { data, form } = $props();
</script>

<svelte:head><title>Infoterminal koppeln · Intranet</title></svelte:head>

<div class="stapel lesen">
	<h1>Infoterminal koppeln</h1>
	{#if data.angemeldet}
		<p class="meldung warnung" role="status">
			Du bist in diesem Browser angemeldet. Melde dich zuerst ab oder nimm ein eigenes Gerät für das
			Infoterminal.
		</p>
		<p><a href={resolve('/(app)')}>Zur Startseite</a></p>
	{:else}
		<p>
			Dieses Gerät ist noch kein Infoterminal. Den Code dafür erzeugt die Verwaltung unter
			„Infoterminals“.
		</p>
		<form method="POST" class="karte felder">
			{#if form?.fehler}<p class="meldung fehler" role="alert">{form.fehler}</p>{/if}
			<label class="feld">
				<span>Kopplungscode</span>
				<input
					name="code"
					required
					maxlength="20"
					autocomplete="off"
					autocapitalize="characters"
					spellcheck="false"
					placeholder="ABCDE-FGHJK"
				/>
			</label>
			<p class="hinweis">
				Danach zeigt dieser Browser nur noch das Infoterminal. Anmelden geht hier erst wieder, wenn
				die Verwaltung das Gerät entfernt.
			</p>
			<button class="knopf gross" type="submit">Koppeln</button>
		</form>
	{/if}
</div>

<style>
	.lesen {
		max-width: 40rem;
	}
	h1,
	p {
		margin: 0;
	}
	input {
		font-size: 1.4rem;
		letter-spacing: 0.08em;
	}
</style>
