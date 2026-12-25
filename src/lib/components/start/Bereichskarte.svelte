<script lang="ts">
	/**
	 * Rahmen einer Karte in „Für dich“: Überschrift, Link zur ganzen Liste und Inhalt.
	 * Am PC stehen die Karten nebeneinander, auf dem Handy ist nur die gewählte zu
	 * sehen (die Reiter dazu stehen in FuerDich.svelte).
	 */
	import type { Snippet } from 'svelte';

	let {
		id,
		titel,
		link,
		aus,
		leer = false,
		neuZahl = 0,
		children
	}: {
		id: string;
		titel: string;
		/** href mit resolve() gebildet */
		link?: { href: string; text: string };
		/** Handy: ein anderer Bereich ist gewählt */
		aus: boolean;
		/** Ohne Inhalt: am PC ausgeblendet */
		leer?: boolean;
		/** Ungelesene Einträge, als Schild an der Überschrift */
		neuZahl?: number;
		children: Snippet;
	} = $props();
</script>

<section
	id="bereich-{id}"
	class="karte block {id === 'neuigkeiten' ? 'neuigkeiten' : 'seite'}"
	class:aus
	class:leer
	aria-labelledby="karte-{id}"
>
	<div class="kartenkopf">
		<h2 id="karte-{id}">
			{titel}{#if neuZahl}&nbsp;<span class="neuschild">{neuZahl} neu</span>{/if}
		</h2>
		{#if link}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- mit resolve() übergeben -->
			<a class="aktionslink" href={link.href}>{link.text}</a>
		{/if}
	</div>
	{@render children()}
</section>

<style>
	h2 {
		margin: 0;
		font-size: 18px;
	}
	.block {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.kartenkopf {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
	}
	.kartenkopf .aktionslink {
		min-height: 44px;
	}
	.neuschild {
		font-size: 12px;
		font-weight: 700;
		color: #fff;
		background: var(--fill);
		border-radius: 999px;
		padding: 2px 8px;
		vertical-align: 2px;
	}
	.seite.leer {
		display: none;
	}

	@media (max-width: 599px) {
		.karte {
			border: 0;
			padding: 0;
			background: none;
			box-shadow: none;
		}
		.seite.leer {
			display: flex;
		}
		.karte.aus {
			display: none;
		}
		h2 {
			font-size: 15px;
		}
	}
</style>
