<script lang="ts">
	/** Neuigkeiten: ein Aufmacher mit Bild und Auszug, darunter bis zu drei weitere. */
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import { formatDay, formatWhen } from '#lib/news.ts';
	import Bereichskarte from './Bereichskarte.svelte';
	import type { Beitrag } from './typen.ts';

	let {
		beitraege,
		ungelesen,
		neuZahl,
		aus
	}: {
		beitraege: Beitrag[];
		/** Nach dem letzten Besuch der Neuigkeiten erschienen? */
		ungelesen: (beitrag: Beitrag) => boolean;
		neuZahl: number;
		aus: boolean;
	} = $props();

	/** Aufmacher: angeheftet oder mit Bild bevorzugt, sonst der neueste */
	const aufmacher = $derived(
		beitraege.find((n) => n.pinned && n.vorschau.bilder.length) ??
			beitraege.find((n) => n.vorschau.bilder.length) ??
			beitraege[0]
	);
	const weitere = $derived(beitraege.filter((n) => n !== aufmacher).slice(0, 3));

	// Symbole
	const TABELLE = 'M3 5h18v14h-18zM3 10h18M3 15h18M9 5v14';
	const TEXT = 'M5 6h14M5 10h14M5 14h10M5 18h6';
	const SCHLOSS =
		'M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2zM8 11v-4a4 4 0 1 1 8 0v4';
	const PIN = 'M15 4.5l-4 4l-4 1.5l-1.5 1.5l7 7l1.5 -1.5l1.5 -4l4 -4M9 15l-4.5 4.5M14.5 4l5.5 5.5';
</script>

<!-- Absender wie in der Übersicht der Neuigkeiten: Kürzel, Einheit, Art und Datum -->
{#snippet absender(n: Beitrag)}
	{@const name = n.sender.name}
	<span class="meta absender">
		<span class="kuerzel" aria-hidden="true">{name.length <= 3 ? name : name.charAt(0)}</span>
		<strong>{name}</strong>
		<span>{n.sender.label} · {formatDay(n.publishAt)}</span>
		{#if n.intern}<span class="schild intern">
				<Icon d={SCHLOSS} size={12} stroke={2.2} />Intern · {name}
			</span>{/if}
	</span>
{/snippet}

<Bereichskarte
	id="neuigkeiten"
	titel="Neuigkeiten"
	link={{ href: resolve('/(app)/neuigkeiten'), text: 'Alle Neuigkeiten' }}
	{aus}
	{neuZahl}
>
	{#if !aufmacher}
		<p class="hinweis">
			Noch keine Neuigkeiten für dich. Sobald etwas veröffentlicht wird, steht es hier.
		</p>
	{:else}
		<article class="aufmacher">
			{#if aufmacher.vorschau.bilder.length}
				<img class="aufmacherbild" src={aufmacher.vorschau.bilder[0]} alt="" loading="lazy" />
			{/if}
			<div class="aufmachertext">
				<div class="schilder">
					{#if aufmacher.pinned}<span class="schild mit-symbol">
							<Icon d={PIN} size={12} stroke={2.2} />Angeheftet
						</span>{/if}
					{#if aufmacher.urgent && aufmacher.urgentUntil}<span class="schild rot">
							Dringend bis {formatWhen(aufmacher.urgentUntil)}
						</span>{/if}
				</div>
				<h3>
					<a
						class="dehnen titellink"
						href={resolve('/(app)/neuigkeiten/[id]', { id: aufmacher.id })}
					>
						{#if ungelesen(aufmacher)}<span class="punkt" aria-hidden="true"></span><span
								class="sr-only"
							>
								Neu:
							</span>{/if}{aufmacher.title}
					</a>
				</h3>
				{@render absender(aufmacher)}
				{#if aufmacher.excerpt}<p class="auszug">{aufmacher.excerpt}</p>{/if}
			</div>
		</article>
		{#if weitere.length}
			<ul class="zeilen">
				{#each weitere as n (n.id)}
					<li class="kurz">
						{#if n.vorschau.bilder.length}
							<img class="vorschau" src={n.vorschau.bilder[0]} alt="" loading="lazy" />
						{:else}
							<span class="vorschau ohnebild" aria-hidden="true">
								<Icon d={n.vorschau.hatTabelle ? TABELLE : TEXT} size={18} stroke={1.8} />
							</span>
						{/if}
						<span class="was">
							<a class="dehnen titellink" href={resolve('/(app)/neuigkeiten/[id]', { id: n.id })}>
								{#if ungelesen(n)}<span class="punkt" aria-hidden="true"></span><span
										class="sr-only"
									>
										Neu:
									</span>{/if}{n.title}
							</a>
							{@render absender(n)}
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</Bereichskarte>

<style>
	.aufmacher {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 12px 16px;
		padding-bottom: 12px;
	}
	.aufmacherbild {
		flex: 1 1 220px;
		max-width: 280px;
		height: 150px;
		object-fit: cover;
		border-radius: 12px;
	}
	.aufmachertext {
		flex: 999 1 240px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	h3 {
		margin: 0;
		font-size: 19px;
		line-height: 1.3;
	}
	.auszug {
		margin: 0;
		color: var(--mu);
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.schilder {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.schilder:empty {
		display: none;
	}
	.mit-symbol {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.schild.rot {
		background: var(--rot);
		color: #fff;
	}
	.punkt {
		display: inline-block;
		width: 8px;
		height: 8px;
		margin-right: 6px;
		border-radius: 50%;
		background: var(--fill);
		vertical-align: 2px;
	}
	.zeilen {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.kurz {
		position: relative;
		display: flex;
		align-items: center;
		gap: 12px;
		margin: 0 -6px;
		padding: 10px 6px;
		border-top: 1px solid var(--bd);
		border-radius: 10px;
	}
	.kurz:hover {
		background: var(--bg);
	}
	.kurz .titellink {
		font-weight: 600;
	}
	.vorschau {
		flex: none;
		width: 64px;
		height: 46px;
		border: 1px solid var(--bd);
		border-radius: 8px;
		background: var(--sf);
		object-fit: cover;
	}
	.vorschau.ohnebild {
		display: inline-grid;
		place-items: center;
		background: var(--tint);
		color: var(--ac);
	}
	.was {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.dehnen::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.meta {
		font-size: 13px;
		color: var(--mu);
	}
	.absender {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2px 6px;
	}
	.absender strong {
		color: var(--tx);
	}
	.kuerzel {
		flex: none;
		width: 20px;
		height: 20px;
		border-radius: 6px;
		background: var(--fill);
		color: #fff;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
		font-size: 10px;
	}

	@media (max-width: 599px) {
		.aufmacherbild {
			max-width: none;
		}
	}
</style>
