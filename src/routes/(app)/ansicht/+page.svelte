<script lang="ts">
	import { enhance } from '$app/forms';
	import { uhrzeit } from '#lib/ansicht.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Ansicht als {data.name} · Intranet</title></svelte:head>

<h1>Ansicht als {data.name}</h1>

{#if data.gesperrt === 'bereich'}
	<p class="meldung warnung" role="status">
		Persönlicher Bereich: Nachrichten, Benachrichtigungen, Konto und Entwürfe von {data.name} sind in
		der Ansicht nicht sichtbar.
	</p>
{:else if data.gesperrt === 'aktion'}
	<p class="meldung warnung" role="status">
		In der Ansicht als {data.name} kannst du nichts ändern.
	</p>
{/if}

<section class="karte stapel">
	<p>
		Du siehst das Intranet mit den Rechten von <strong>{data.name}</strong>: dieselben Menüpunkte,
		Inhalte und Knöpfe. Ändern kannst du nichts.
	</p>
	<ul>
		<li>Nachrichten, Benachrichtigungen, Konto und Entwürfe bleiben gesperrt.</li>
		<li>Inhalte „Nur für unser Team“ zeigen nur den Titel.</li>
		<li>
			Die Ansicht endet automatisch um {uhrzeit(data.bis)} Uhr.
		</li>
		<li>{data.name} wird benachrichtigt, Start und Ende stehen im Protokoll.</li>
	</ul>
	<form method="POST" action="/ansicht?/beenden" use:enhance>
		<button class="knopf">Ansicht beenden</button>
	</form>
</section>
