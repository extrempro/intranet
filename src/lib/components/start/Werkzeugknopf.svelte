<script lang="ts">
	/** Kleiner Knopf beim Anpassen der Startseite: verschieben oder entfernen. */
	let {
		zeichen,
		label,
		disabled = false,
		onclick
	}: {
		/** Sichtbares Zeichen, z. B. „←“ */
		zeichen: string;
		/** Zugänglicher Name mit dem Eintrag, z. B. „Kalender nach links“ */
		label: string;
		disabled?: boolean;
		onclick: () => void;
	} = $props();
</script>

<button type="button" aria-label={label} {disabled} {onclick}>{zeichen}</button>

<style>
	button {
		flex: none;
		width: 64px;
		height: 46px;
		border-radius: 8px;
		border: 1px solid var(--bd);
		background: var(--sf);
		color: var(--tx);
		font: inherit;
		font-size: 18px;
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.35;
		cursor: not-allowed;
	}
</style>
