<!-- A library card. Only indicators can be dragged onto the diagram. -->
<script>
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import { dragLink } from '$lib/planner/drag-link.js';

	let { card, chosen = null, linked = false, drag = null, onclick, onhot = () => {} } = $props();

	const draggable = $derived(Boolean(drag) && card.kind === 'indicator');
	const ticked = $derived(chosen?.items.length ?? 0);

	const report = (on) => onhot(on && chosen ? chosen.targets : null);
</script>

<button
	type="button"
	class="world-chip library-card"
	data-chip={card.id}
	data-chosen={chosen ? '' : undefined}
	data-linked={linked ? '' : undefined}
	{@attach draggable && dragLink(card.id, drag)}
	{onclick}
	onpointerenter={() => report(true)}
	onpointerleave={() => report(false)}
	onfocus={() => report(true)}
	onblur={() => report(false)}
>
	{#if draggable}
		<span class="card-grip" data-drag-handle aria-hidden="true" title="Drag to a part of the diagram"><GripVertical size={17} /></span>
	{/if}
	<span class="card-copy">
		<span class="card-title">{card.label}</span>
		<span class="card-description" aria-hidden="true">{card.description}</span>
	</span>
	{#if ticked}
		<span class="tabular-nums" aria-hidden="true">{ticked}</span>
	{/if}
	{#if chosen}
		<span class="sr-only">, in your plan{ticked ? `, ${ticked} picked` : ''}</span>
	{/if}
</button>

<style>
	button.library-card {
		width: clamp(10.5rem, 24vw, 14rem);
		height: 88px;
		align-items: flex-start;
		padding: 10px 11px;
		border: 0;
		background: var(--world-tile);
	}
	button.library-card:hover { background: var(--world-surface-strong); }
	button.library-card[data-chosen] {
		background: #314955;
		color: var(--world-text);
	}
	button.library-card[data-linked] { background: #476776; }
	button.library-card[data-linked]:not(:focus-visible) { outline: none; }
	.card-copy { display: grid; min-width: 0; gap: 4px; }
	.card-title, .card-description {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.card-title { font-weight: 650; }
	.card-description { font-size: 12px; color: var(--world-muted); }
	.card-grip {
		display: grid;
		place-items: center;
		margin-block: -10px;
		margin-inline-start: -8px;
		min-width: 26px;
		height: 86px;
		color: var(--world-faint);
		cursor: grab;
		touch-action: none;
		user-select: none;
	}
	.card-grip:active { cursor: grabbing; }
</style>
