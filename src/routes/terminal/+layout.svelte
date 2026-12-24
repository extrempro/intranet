<script lang="ts">
	/**
	 * Rahmen der Infoterminals (Kap. 8.18): große Schrift, keine Anmeldung, keine
	 * Links nach außen. Nach Inaktivität zurück zur Startansicht, mit Vorwarnung
	 * (WCAG 2.2.1); auf der Startansicht regelmäßig neue Inhalte.
	 */
	import { onMount } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page, updated } from '$app/state';
	import { RUHE_S, WARNUNG_S, NEU_LADEN_S } from '#lib/terminal.ts';

	let { data, children } = $props();

	const start = $derived(page.url.pathname === '/terminal');
	let ruhig = $state(0);
	const rest = $derived(RUHE_S + WARNUNG_S - ruhig);
	const warnung = $derived(data.gekoppelt && !start && ruhig >= RUHE_S);

	const aktiv = () => (ruhig = 0);

	/** Ohne Netz nichts laden: Sonst bliebe das Terminal auf einer Fehlerseite des Browsers stehen. */
	async function erreichbar() {
		try {
			return (await fetch('/health', { cache: 'no-store' })).ok;
		} catch {
			return false;
		}
	}

	onMount(() => {
		let laeuft = false;
		const takt = setInterval(async () => {
			if (!data.gekoppelt || laeuft) return;
			ruhig += 1;
			const faellig = start ? ruhig >= NEU_LADEN_S : rest <= 0;
			if (!faellig) return;
			laeuft = true;
			try {
				if (await erreichbar()) {
					if (updated.current) location.assign('/terminal');
					else if (start) await invalidateAll();
					else await goto(resolve('/terminal'));
					window.scrollTo(0, 0);
				}
			} finally {
				ruhig = 0;
				laeuft = false;
			}
		}, 1000);
		return () => clearInterval(takt);
	});
</script>

<svelte:window onpointerdown={aktiv} onkeydown={aktiv} onscroll={aktiv} />

<div class="terminal akzent" style={data.akzent}>
	<header>
		<div class="marke">
			{#if data.marke.logoHell}
				<img class="logo-hell" src={data.marke.logoHell} alt={data.marke.name} />
				<img class="logo-dunkel" src={data.marke.logoDunkel} alt={data.marke.name} />
			{:else}
				<strong>{data.marke.name}</strong>
			{/if}
		</div>
		{#if data.gekoppelt && !start}
			<a class="knopf gross" href={resolve('/terminal')}>← Zur Übersicht</a>
		{/if}
	</header>
	<main id="inhalt">{@render children()}</main>
	<div role="status" class="warnung" class:sichtbar={warnung}>
		{#if warnung}
			<span>Noch da? Gleich geht es zurück zur Übersicht.</span>
			<button class="knopf gross" type="button" onclick={aktiv}>Weiterlesen</button>
		{/if}
	</div>
</div>

<style>
	.terminal {
		min-height: 100vh;
		box-sizing: border-box;
		background: var(--bg);
		color: var(--tx);
		font-size: 1.2rem;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 56px;
		padding: 16px clamp(16px, 3vw, 48px);
		background: var(--sf);
		border-bottom: 1px solid var(--bd);
	}
	.marke {
		font-size: 1.4rem;
	}
	.marke img {
		max-height: 48px;
		max-width: 220px;
		object-fit: contain;
	}
	.logo-dunkel {
		display: none;
	}
	:global([data-theme='dunkel']) .logo-hell {
		display: none;
	}
	:global([data-theme='dunkel']) .logo-dunkel {
		display: block;
	}
	@media (prefers-color-scheme: dark) {
		:global([data-theme='auto']) .logo-hell {
			display: none;
		}
		:global([data-theme='auto']) .logo-dunkel {
			display: block;
		}
	}
	main {
		max-width: 1500px;
		margin: 0 auto;
		padding: 24px clamp(16px, 3vw, 48px) 120px;
	}
	.terminal :global(.gross) {
		min-height: 52px;
		font-size: 1.1rem;
	}
	.warnung {
		display: none;
	}
	.warnung.sichtbar {
		position: fixed;
		inset: auto 16px 16px;
		z-index: 20;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 12px 24px;
		padding: 16px 24px;
		border: 1px solid var(--bd);
		border-radius: var(--radius);
		background: var(--sf);
		box-shadow: var(--shadow);
	}
</style>
