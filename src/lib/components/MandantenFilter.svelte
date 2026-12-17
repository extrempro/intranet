<script lang="ts">
	// Knopf „Filter“ für weitere Mandanten – gleiche Bedienung wie im Kalender
	import { imFenster } from '#lib/imFenster.ts';

	type Mandant = { id: string; name: string; eigener: boolean; an: boolean };
	let { mandanten, action, zurueck }: { mandanten: Mandant[]; action: string; zurueck: string } =
		$props();

	const weitere = $derived(mandanten.filter((m) => m.an && !m.eigener));
	const beschreibung = $derived(
		weitere.length
			? `dein Mandant und ${weitere.map((m) => m.name).join(', ')}`
			: 'nur dein Mandant'
	);
</script>

<details class="mf" data-tour="filter">
	<summary class="pille" class:an={weitere.length > 0}>
		Filter{weitere.length ? ' · 1' : ''}
		<span class="sr-only">: {beschreibung}</span>
	</summary>
	<form method="POST" {action} class="mf-liste" use:imFenster>
		<input type="hidden" name="zurueck" value={zurueck} />
		<fieldset class="mf-gruppe">
			<legend class="mf-titel">Mandanten</legend>
			{#each mandanten as m (m.id)}
				<label>
					<input type="checkbox" name="aus" value={m.id} checked={m.an} disabled={m.eigener} />
					<span>{m.name}</span>
					{#if m.eigener}<span class="hinweis">immer dabei</span>{/if}
				</label>
			{/each}
		</fieldset>
		<button class="knopf klein" type="submit">Übernehmen</button>
	</form>
</details>

<style>
	.mf {
		position: relative;
	}
	.mf-liste {
		position: absolute;
		top: calc(100% + 6px);
		left: 0;
		z-index: 30;
		min-width: 260px;
		display: grid;
		gap: 2px;
		padding: 8px;
		background: var(--sf);
		border: 1px solid var(--bd);
		border-radius: 14px;
		box-shadow: 0 10px 30px rgb(0 0 0 / 0.18);
	}
	.mf-gruppe {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	.mf-titel {
		padding: 4px 8px 0;
		font-size: 13px;
		color: var(--mu);
	}
	label {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 0 8px;
	}
	label span:first-of-type {
		flex: 1;
	}
	input {
		width: 18px;
		height: 18px;
		accent-color: var(--fill);
	}
	.knopf {
		justify-self: start;
		margin-top: 6px;
		min-height: 40px;
		padding: 6px 12px;
		font-size: 14px;
	}
</style>
