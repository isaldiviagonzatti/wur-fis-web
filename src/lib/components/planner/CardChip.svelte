<!--
  CardChip — one indicator, method or data card as a chip, filled when it is in
  the plan. An indicator chip can also be dragged onto the picture (`drag`
  holds the handlers of dragLink). `onhot` reports the pointer or focus on a
  chosen chip.
-->
<script>
	import { dragLink } from '$lib/planner/drag-link.js';

	let { card, chosen = null, linked = false, drag = null, onclick, onhot = () => {} } = $props();

	const draggable = $derived(Boolean(drag) && card.kind === 'indicator');
	const ticked = $derived(chosen?.items.length ?? 0);

	const report = (on) => onhot(on && chosen ? chosen.targets : null);
</script>

<button
	type="button"
	class="world-chip"
	data-chip={card.id}
	data-chosen={chosen ? '' : undefined}
	data-linked={linked ? '' : undefined}
	data-draggable={draggable ? '' : undefined}
	{@attach draggable && dragLink(card.id, drag)}
	{onclick}
	onpointerenter={() => report(true)}
	onpointerleave={() => report(false)}
	onfocus={() => report(true)}
	onblur={() => report(false)}
>
	<span>{card.label}</span>
	{#if ticked}
		<span class="tabular-nums" aria-hidden="true">{ticked}</span>
	{/if}
	{#if chosen}
		<span class="sr-only">, in your plan{ticked ? `, ${ticked} picked` : ''}</span>
	{/if}
</button>
