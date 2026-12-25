<script lang="ts">
	/** Dringende Meldungen ganz oben auf der Startseite, zum Zuklappen (Kap. 8.2). */
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import { formatWhen } from '#lib/news.ts';
	import type { DringendeMeldung } from './typen.ts';

	let { meldungen }: { meldungen: DringendeMeldung[] } = $props();
	const WARNUNG =
		'M12 9v4M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0zM12 16h.01';
</script>

<section aria-label="Dringende Meldungen" class="dringende">
	{#each meldungen as d (d.id)}
		<article class="banner" aria-labelledby="dr-{d.id}">
			<span class="warnsymbol" aria-hidden="true">
				<Icon d={WARNUNG} size={22} stroke={2} />
			</span>
			<div class="banner-inhalt">
				<div class="banner-kopf">
					<span class="dringend">Dringend</span>
					<span class="quelle">{d.sender}</span>
					{#if d.audience}<span class="schild rand">{d.audience}</span>{/if}
				</div>
				<h2 id="dr-{d.id}">{d.title}</h2>
				{#if d.text}<p>{d.text}</p>{/if}
				<div class="banner-aktionen">
					<form
						method="POST"
						action="/neuigkeiten/{d.id}?/zuklappen"
						use:enhance={() =>
							async ({ update }) =>
								update({ invalidateAll: true })}
					>
						<button class="knopf klein" type="submit">Gelesen, zuklappen</button>
					</form>
					<a class="knopf zweit klein" href={resolve('/(app)/neuigkeiten/[id]', { id: d.id })}>
						Zur Meldung
					</a>
					<span class="bis">Dringend bis {formatWhen(d.until)}</span>
				</div>
			</div>
		</article>
	{/each}
</section>

<style>
	.dringende {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.banner {
		display: flex;
		gap: 14px;
		padding: 16px;
		border-radius: 16px;
		background: var(--err-bg);
		border: 2px solid var(--err-bd);
		color: var(--tx);
	}
	.warnsymbol {
		flex: none;
		width: 40px;
		height: 40px;
		border-radius: 12px;
		background: var(--rot);
		color: #fff;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.banner-inhalt {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.banner-kopf {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 10px;
		font-size: 13px;
	}
	.dringend {
		font-weight: 700;
		color: var(--err-tx);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.quelle {
		font-weight: 600;
	}
	h2 {
		margin: 0;
		font-size: 19px;
		line-height: 1.3;
	}
	.banner p {
		margin: 0;
	}
	.banner-aktionen {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
		margin-top: 4px;
	}
	.bis {
		font-size: 13px;
		color: var(--mu);
	}
	.klein {
		min-height: 40px;
		padding: 6px 14px;
		font-size: 14px;
	}
</style>
