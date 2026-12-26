<!--
  PartPopover — about one part of the food system, opened when it is added:
  what it is, indicators that fit it (a click adds one and links it to the
  part), and taking the part out again.
-->
<script>
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { indicatorsFor } from '$lib/planner/evidence.js';
	import { ELEMENT_ICONS } from '$lib/planner/element-icons.js';

	let { content, plan, id, onlink, onremove } = $props();

	const element = $derived(content.elementsById.get(id));
	const Icon = $derived(ELEMENT_ICONS[id]);
	const linked = $derived(
		new Set(plan.cards.filter((card) => card.targets.includes(id)).map((card) => card.ref))
	);
	// The suggestions, and any other indicator already linked to this part.
	const indicators = $derived.by(() => {
		const suggested = indicatorsFor(content, element).map((item) => item.entry);
		const others = [...linked]
			.filter((ref) => !suggested.some((card) => card.id === ref))
			.map((ref) => content.cardsById.get(ref));
		return [...suggested, ...others];
	});
</script>

{#snippet source(text, doi)}
	{#if text}
		<p class="world-muted text-sm">
			Source ·
			{#if doi}
				<a
					href="https://doi.org/{doi}"
					target="_blank"
					rel="external noopener"
					class="underline underline-offset-2">{text}</a
				>
			{:else}
				{text}
			{/if}
		</p>
	{/if}
{/snippet}

<div class="space-y-4">
	<div>
		<h2 class="flex items-center gap-3 text-lg leading-6 font-medium">
			{#if Icon}<Icon size={24} strokeWidth={1.5} class="shrink-0" aria-hidden="true" />{/if}
			{element.label}
		</h2>
		<p class="mt-2">{element.short}</p>
		{#if element.definition}
			<details class="group mt-1">
				<summary
					class="world-muted flex min-h-8 cursor-pointer list-none items-center gap-1 text-sm pointer-coarse:min-h-10"
				>
					<ChevronRight
						size={16}
						class="transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none"
						aria-hidden="true"
					/>
					Definition and sources
				</summary>
				<div class="space-y-2 pt-1 text-sm leading-relaxed">
					<p>{element.definition}</p>
					{@render source(element.source, element.doi)}
					{#if element.items?.length}
						<ul class="list-disc space-y-1 pl-5">
							{#each element.items as item (item)}
								<li>{item}</li>
							{/each}
						</ul>
						{@render source(element.items_source, element.source ? undefined : element.doi)}
					{/if}
					{#each element.parts ?? [] as part (part.label)}
						<p><span class="font-medium">{part.label}.</span> {part.text}</p>
					{/each}
					{@render source(element.parts_source)}
				</div>
			</details>
		{/if}
	</div>

	<div>
		<h3 class="mb-2 text-sm font-medium">Indicators to measure this</h3>
		{#if indicators.length}
			<ul class="flex flex-wrap gap-2">
				{#each indicators as card (card.id)}
					<li>
						<button
							type="button"
							class="world-chip"
							data-measure={card.id}
							aria-pressed={linked.has(card.id)}
							onclick={() => onlink(card.id, !linked.has(card.id))}
						>
							{card.label}
						</button>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="world-muted text-sm">Open the Library and choose a card to link it to this part.</p>
		{/if}
	</div>

	<button type="button" class="world-link" onclick={onremove}>Remove</button>
</div>
