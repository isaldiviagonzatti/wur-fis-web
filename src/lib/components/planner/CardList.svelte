<!--
  CardList — every card of one kind as chips, alphabetically, with the
  catch-all card last.
-->
<script>
	import { CATCH_ALL } from '$lib/planner/evidence.js';
	import CardChip from './CardChip.svelte';

	let { content, plan, kind, drag, onpick, onhot } = $props();

	const chosenByRef = $derived(new Map(plan.cards.map((card) => [card.ref, card])));
	const label = $derived(content.cardKinds.find((entry) => entry.value === kind).label);
	const cards = $derived(
		content.cards
			.filter((card) => card.kind === kind)
			.toSorted(
				(a, b) => CATCH_ALL.test(a.id) - CATCH_ALL.test(b.id) || a.label.localeCompare(b.label)
			)
	);
</script>

<h2 class="mb-3 text-base font-medium">All {label.toLowerCase()}</h2>
<ul class="flex flex-wrap gap-2">
	{#each cards as card (card.id)}
		<li data-listed={card.id}>
			<CardChip
				{card}
				{drag}
				{onhot}
				chosen={chosenByRef.get(card.id)}
				onclick={() => onpick(card.id)}
			/>
		</li>
	{/each}
</ul>
