<!--
  CardStep — the indicators, methods or data of the plan: first the ones that
  go with what is already chosen, then all others, with a search field when the
  list is long.
-->
<script>
	import SearchClearButton from '$lib/components/SearchClearButton.svelte';
	import { searchCards } from '$lib/planner/planner-data.js';
	import ChoiceTile from './ChoiceTile.svelte';

	const SEARCH_ABOVE = 8;

	let {
		content,
		kind,
		title = '',
		chosen,
		recommended,
		hasTargets,
		hint = true,
		ontoggle,
		oninfo,
		onchoosefirst
	} = $props();

	let query = $state('');

	const plural = $derived(kind.label.toLowerCase());
	const suggestedIds = $derived(new Set(recommended.map((item) => item.entry.id)));
	const others = $derived(
		searchCards(content, kind.value, '').filter(({ card }) => !suggestedIds.has(card.id))
	);
	// A search looks at every card, so a suggested one is found too.
	const results = $derived(query.trim() ? searchCards(content, kind.value, query) : others);

	function goesWith(why) {
		const elements = why.filter(({ target }) => content.elementsById.get(target.id) === target);
		const best = (elements.length ? elements : why).toSorted((a, b) => b.shared - a.shared);
		return `Goes with ${best
			.slice(0, 2)
			.map(({ target }) => target.label)
			.join(', ')}`;
	}
</script>

{#snippet tile(card, detail)}
	<li data-card={card.id}>
		<ChoiceTile
			label={card.label}
			{detail}
			selected={chosen.has(card.id)}
			onclick={() => ontoggle(card.id)}
			oninfo={() => oninfo('card', card.id)}
		/>
	</li>
{/snippet}

<div class="space-y-6">
	{#if title}<h3 class="text-xl font-semibold tracking-tight">{title}</h3>{/if}

	{#if recommended.length}
		<div>
			<h4 class="field-label mb-3">Suggested for your plan</h4>
			<ul class="grid gap-3">
				{#each recommended as item (item.entry.id)}
					{@render tile(item.entry, goesWith(item.why))}
				{/each}
			</ul>
		</div>
	{:else if !hasTargets && hint}
		<p class="text-base">
			Choose parts of the food system or outcomes first to get suggestions.
			<button
				type="button"
				class="min-h-11 cursor-pointer font-medium underline underline-offset-4"
				onclick={onchoosefirst}
			>
				Go to Food system
			</button>
		</p>
	{/if}

	<div>
		<h4 class="field-label mb-3">All {plural}</h4>
		{#if others.length > SEARCH_ABOVE}
			<div class="relative mb-3">
				<input
					type="text"
					role="searchbox"
					aria-label="Search {plural}"
					placeholder="Search {plural}"
					autocomplete="off"
					bind:value={query}
					class="h-12 w-full rounded-md border border-input bg-transparent px-3 pr-10 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
				/>
				{#if query}<SearchClearButton onclick={() => (query = '')} />{/if}
			</div>
		{/if}
		<ul class="grid gap-3">
			{#each results as { card, hit } (card.id)}
				{@render tile(card, hit ? `includes: ${hit}` : '')}
			{/each}
		</ul>
		{#if !results.length}
			<p class="text-base text-muted-foreground">
				{query.trim() ? 'Nothing matches your search.' : 'All are shown above.'}
			</p>
		{/if}
	</div>
</div>
