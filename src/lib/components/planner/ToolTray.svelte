<!-- A single horizontal shelf for browsing the planner catalogue. -->
<script>
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { CATCH_ALL } from '$lib/planner/evidence.js';
	import { KIND_ICONS } from '$lib/planner/element-icons.js';
	import { horizontalWheel } from '$lib/planner/horizontal-scroll.js';
	import { searchCards } from '$lib/planner/planner-data.js';
	import CardChip from './CardChip.svelte';

	const GROUPS = [
		{ kind: 'indicator', label: 'Indicators' },
		{ kind: 'method', label: 'Methods' },
		{ kind: 'data', label: 'Data' }
	];

	let { content, plan, linked, drag, onpick, onhot } = $props();
	let kind = $state('indicator');
	let query = $state('');
	let rail;
	let scrollLeft = $state(0);
	let railWidth = $state(0);
	let contentWidth = $state(0);

	const group = $derived(GROUPS.find((entry) => entry.kind === kind));
	const chosenByRef = $derived(new Map(plan.cards.map((card) => [card.ref, card])));
	const cards = $derived(searchCards(content, kind, query).map(({ card }) => card).sort(byLabel));

	function byLabel(a, b) {
		return CATCH_ALL.test(a.id) - CATCH_ALL.test(b.id) || a.label.localeCompare(b.label);
	}

	function choose(next) {
		kind = next;
		query = '';
		if (rail) rail.scrollLeft = 0;
	}

	function scrollRail(node) {
		rail = node;
		return horizontalWheel(node);
	}

	function slide(direction) {
		const distance = rail.querySelector('li')?.getBoundingClientRect().width ?? railWidth;
		const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
		rail.scrollBy({ left: direction * (distance + 8), behavior });
	}
</script>

<section aria-label="Library" class="library-rail" data-group={kind}>
	<div class="library-controls">
		<div class="library-kinds" role="group" aria-label="Library categories">
			{#each GROUPS as entry (entry.kind)}
				{@const Icon = KIND_ICONS[entry.kind]}
				<button type="button" aria-pressed={kind === entry.kind} onclick={() => choose(entry.kind)}>
					<Icon size={16} strokeWidth={1.5} aria-hidden="true" />{entry.label}
				</button>
			{/each}
		</div>
		<input type="search" class="world-input library-search" aria-label="Search {group.label.toLowerCase()}" placeholder="Search {group.label.toLowerCase()}" bind:value={query} oninput={() => { rail.scrollLeft = 0; }} />
		<div class="library-arrows">
			<button type="button" class="world-icon-button" aria-label="Previous cards" disabled={scrollLeft < 2} onclick={() => slide(-1)}><ChevronLeft size={18} /></button>
			<button type="button" class="world-icon-button" aria-label="Next cards" disabled={scrollLeft + railWidth >= contentWidth - 2} onclick={() => slide(1)}><ChevronRight size={18} /></button>
		</div>
	</div>
	<div class="library-scroll" {@attach scrollRail} bind:clientWidth={railWidth} onscroll={(event) => (scrollLeft = event.currentTarget.scrollLeft)}>
		<ul class="library-cards" bind:offsetWidth={contentWidth}>
			{#each cards as card (card.id)}
				<li data-listed={card.id}>
					<CardChip {card} {drag} {onhot} chosen={chosenByRef.get(card.id)} linked={linked.has(card.id)} onclick={() => onpick(card.id)} />
				</li>
			{:else}
				<li class="world-muted px-1 py-3 text-sm">No matching {group.label.toLowerCase()}.</li>
			{/each}
		</ul>
	</div>
</section>

<style>
	.library-controls, .library-kinds, .library-arrows {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.library-controls {
		flex-wrap: wrap;
		margin-bottom: 5px;
		column-gap: 12px;
	}
	.library-kinds button {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding-inline: 8px;
		border-bottom: 2px solid transparent;
		cursor: pointer;
		color: var(--world-muted);
		font-size: 13px;
	}
	.library-kinds button[aria-pressed='true'] {
		border-bottom-color: var(--world-ink);
		color: var(--world-ink);
		font-weight: 650;
	}
	.library-arrows { margin-inline-start: auto; }
	.library-arrows button:disabled { opacity: .35; cursor: default; }
	.library-search { width: min(100%, 14rem); padding-block: 4px; }
	.library-scroll {
		overflow-x: auto;
		overscroll-behavior-x: contain;
	}
	.library-cards {
		display: flex;
		width: max-content;
		gap: 8px;
		padding: 4px 4px 8px;
	}
	@media (max-width: 550px) {
		.library-controls { gap: 2px 6px; }
		.library-kinds button { padding-inline: 5px; }
		.library-arrows { display: none; }
	}
</style>
