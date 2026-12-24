<script lang="ts">
	import { resolve } from '$app/paths';
	import QrHandy from '#lib/components/QrHandy.svelte';
	import { dayHeading, timeLabel } from '#lib/calendar.ts';
	import { berlinNow, closureRange, closureTitle } from '#lib/canteen.ts';
	import { formatDay } from '#lib/news.ts';
	import { formatRange } from '#lib/plans.ts';

	let { data } = $props();
	const k = $derived(data.kantine);
	const heute = $derived(k?.today ?? berlinNow().date);
	const leer = $derived(
		!k && !data.beitraege.length && !data.termine.length && !data.plaene.length
	);
</script>

<svelte:head><title>Infoterminal</title></svelte:head>

<h1>Willkommen</h1>
<div class="raster" class:mitte={data.beitraege.length > 0}>
	{#if data.beitraege.length}
		<section class="karte neues" aria-labelledby="h-neues">
			<h2 id="h-neues">Neuigkeiten</h2>
			<ul>
				{#each data.beitraege as b (b.id)}
					<li>
						<a href={resolve('/terminal/beitraege/[id]', { id: b.id })}>
							<span class="titelzeile">
								<strong>{b.title}</strong>
								{#if b.dringend}<span class="schild rot">Dringend</span>{/if}
							</span>
							<span>{b.auszug}</span>
							<span class="hinweis">{b.unitName} · {formatDay(b.publishAt)}</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<div class="rest">
		{#if k}
			<section class="karte" aria-labelledby="h-kantine">
				<h2 id="h-kantine">{k.name}</h2>
				{#if k.activeClosure}
					<p><strong>{closureTitle(k.activeClosure)}</strong> · {closureRange(k.activeClosure)}</p>
				{:else}
					<p><strong>{k.closedToday ? 'Heute geschlossen' : k.status.text}</strong></p>
				{/if}
				<a class="knopf gross" href={resolve('/terminal/speiseplan')}>Speiseplan und Zeiten</a>
			</section>
		{/if}

		{#if data.plaene.length}
			<section class="karte" aria-labelledby="h-plaene">
				<h2 id="h-plaene">Pläne</h2>
				<ul>
					{#each data.plaene as p (p.id)}
						<li>
							<a href={resolve('/terminal/plaene/[id]', { id: p.id })}>
								<strong>{p.title}</strong>
								<span class="hinweis">{formatRange(p.validFrom, p.validUntil)}</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if data.termine.length}
			<section class="karte" aria-labelledby="h-termine">
				<h2 id="h-termine">Termine</h2>
				<ul>
					{#each data.termine as t (t.id)}
						<li>
							<a href={resolve('/terminal/termine/[id]', { id: t.id })}>
								<strong>{t.title}</strong>
								<span>
									{dayHeading(t.date, heute)} · {timeLabel(t)}{#if t.place}&nbsp;· {t.place}{/if}
								</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if leer}
			<p class="karte" role="status">Im Moment gibt es hier nichts Neues.</p>
		{/if}

		<QrHandy svg={data.qr} text="Alles Weitere findest du im Intranet." />
	</div>
</div>

<style>
	h1 {
		margin: 0 0 16px;
	}
	h2 {
		margin: 0 0 8px;
		font-size: 1.4rem;
	}
	.raster,
	.rest {
		display: grid;
		gap: 20px;
		align-items: start;
	}
	.rest {
		grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr));
	}
	/* Neuigkeiten im Mittelpunkt, alles andere schmal daneben; hochkant darunter */
	@media (min-width: 1000px) and (orientation: landscape) {
		.mitte {
			grid-template-columns: minmax(0, 2fr) minmax(320px, 1fr);
		}
		.mitte .rest {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.neues h2 {
		font-size: 1.7rem;
	}
	.neues li a {
		gap: 6px;
		padding: 18px 0;
	}
	.neues li strong {
		font-size: 1.35rem;
	}
	.neues li:first-child strong {
		font-size: 1.9rem;
		line-height: 1.25;
	}
	.neues li:first-child a > span:not(.hinweis, .titelzeile) {
		font-size: 1.3rem;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: 1px solid var(--bd);
	}
	li a {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 2px;
		min-height: 56px;
		padding: 10px 0;
		color: var(--tx);
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	li a strong {
		color: var(--ac);
	}
	.titelzeile {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
</style>
