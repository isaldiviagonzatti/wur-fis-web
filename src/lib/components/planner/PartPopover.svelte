<!--
  PartPopover — about one part of the food system, opened when it is added:
  what it is, indicators that fit it (a click adds one and links it to the
  part), and taking the part out again.
-->
<script>
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { indicatorsFor } from '$lib/planner/evidence.js';
	import { ELEMENT_ICONS } from '$lib/planner/element-icons.js';

	let { content, plan, id, onindicator, onremove } = $props();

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
	const otherIndicators = $derived(content.cards.filter((card) =>
		card.kind === 'indicator' && !indicators.some((entry) => entry.id === card.id)
	).toSorted((a, b) => a.label.localeCompare(b.label)));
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
		<h2 class="flex items-center gap-3 pr-8 leading-6 font-semibold tracking-wide uppercase">
			{#if Icon}<Icon size={24} strokeWidth={1.5} class="shrink-0" aria-hidden="true" />{/if}
			{element.label}
		</h2>
		{#if element.definition}
			<details class="group mt-2">
				<summary
					class="flex min-h-8 cursor-pointer list-none items-start gap-1.5 pointer-coarse:min-h-10"
				>
					<ChevronRight
						size={16}
						class="mt-1 shrink-0 transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none"
						aria-hidden="true"
					/>
					{element.short}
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
		{:else}
			<p class="mt-2">{element.short}</p>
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
							aria-haspopup="dialog"
						data-chosen={linked.has(card.id) ? '' : undefined}
							onclick={() => onindicator(card.id)}
						>
							{card.label}{#if linked.has(card.id)}<span class="sr-only">, linked</span>{/if}
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		{#if otherIndicators.length}
			<select class="world-input mt-2" aria-label="Choose an indicator" onchange={(event) => onindicator(event.currentTarget.value)}>
				<option value="" disabled selected>{indicators.length ? 'Other indicators' : 'Choose an indicator'}</option>
				{#each otherIndicators as card (card.id)}
					<option value={card.id}>{card.label}</option>
				{/each}
			</select>
		{/if}
	</div>

	<button type="button" class="world-link" onclick={onremove}>Remove</button>
</div>
