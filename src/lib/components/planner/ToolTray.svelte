<!--
  ToolTray — the legend of the board: indicators, methods and data as chips.
  Each group shows what is in the plan, then a few suggestions (the first few
  alphabetically while nothing fits yet), and a button for all cards.
-->
<script>
	import { CATCH_ALL } from '$lib/planner/evidence.js';
	import { KIND_ICONS } from '$lib/planner/element-icons.js';
	import CardChip from './CardChip.svelte';

	const GROUPS = [
		{ kind: 'indicator', label: 'Indicators', shown: 5 },
		{ kind: 'method', label: 'Methods', shown: 3 },
		{ kind: 'data', label: 'Data', shown: 3 }
	];

	let { content, plan, recommended, linked, drag, onpick, onall, onhot } = $props();

	const chosenByRef = $derived(new Map(plan.cards.map((card) => [card.ref, card])));
	const groups = $derived(
		GROUPS.map((group) => {
			const all = content.cards.filter((card) => card.kind === group.kind);
			const open = (card) => !chosenByRef.has(card.id);
			const fitting = recommended[group.kind].map((item) => item.entry).filter(open);
			const fallback = all
				.filter((card) => open(card) && !CATCH_ALL.test(card.id))
				.toSorted((a, b) => a.label.localeCompare(b.label));
			return {
				...group,
				total: all.length,
				chosen: all.filter((card) => !open(card)),
				offered: (fitting.length ? fitting : fallback).slice(0, group.shown)
			};
		})
	);
</script>

<div
	class="grid gap-x-8 gap-y-4 @4xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1.15fr)]"
>
	{#each groups as group (group.kind)}
		{@const Icon = KIND_ICONS[group.kind]}
		<section
			aria-labelledby="tray-{group.kind}"
			data-group={group.kind}
			class="min-w-0"
		>
			<div class="mb-2 flex flex-wrap items-center gap-x-2">
				<Icon size={18} strokeWidth={1.5} aria-hidden="true" />
				<h3 id="tray-{group.kind}" class="text-base font-medium">{group.label}</h3>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				{#each group.chosen as card (card.id)}
					<CardChip
						{card}
						{drag}
						{onhot}
						chosen={chosenByRef.get(card.id)}
						linked={linked.has(card.id)}
						onclick={() => onpick(card.id)}
					/>
				{/each}
				{#each group.offered as card (card.id)}
					<CardChip {card} {drag} onclick={() => onpick(card.id)} />
				{/each}
				<button
					type="button"
					class="world-link"
					data-all={group.kind}
					aria-haspopup="dialog"
					onclick={() => onall(group.kind)}
				>
					All {group.total}
				</button>
			</div>
		</section>
	{/each}
</div>
