<!-- The compact plan shelf and the expanded summary printed beneath the map. -->
<script>
	import Download from '@lucide/svelte/icons/download';
	import ImageDown from '@lucide/svelte/icons/image-down';
	import Table from '@lucide/svelte/icons/table';
	import { KIND_ICONS } from '$lib/planner/element-icons.js';
	import { horizontalWheel } from '$lib/planner/horizontal-scroll.js';
	import PlanCardList from './PlanCardList.svelte';

	let { content, plan, groups, drawing, ongroup, onpart, onnote, onpng, oncsv, onfile } = $props();
</script>

{#if drawing}
	<section data-plan-summary class="print-summary">
		<h2 class="text-2xl font-semibold">Your plan</h2>
		{#if plan.elements.length}
			<p class="mt-1 text-sm"><span class="world-muted">Components · </span>{plan.elements.map((id) => content.elementLabels[id]).join(', ')}</p>
		{/if}
		<div class="print-columns">
			{#each groups.filter((group) => group.count) as group (group.kind)}
				<section class="min-w-0">
					<h3 class="print-group-heading">{group.label}</h3>
					<PlanCardList {content} cards={group.cards} />
				</section>
			{/each}
		</div>
		{#if plan.note?.trim()}
			<section class="mt-4 border-t border-(--world-hairline) pt-3">
				<h3 class="font-semibold">Plan note</h3>
				<p class="world-muted mt-1 text-sm whitespace-pre-wrap">{plan.note}</p>
			</section>
		{/if}
	</section>
{:else}
	<div data-legend class="plan-shelf-grid" data-export="no">
		<div class="min-w-0">
			<div class="plan-groups" role="group" aria-label="Selected cards">
				{#each groups as group (group.kind)}
					{@const Icon = KIND_ICONS[group.kind]}
					<button type="button" class="world-button plan-group" data-plan-group={group.kind} aria-haspopup="dialog" disabled={!group.count} onclick={() => ongroup(group.kind)}>
						<span class="flex items-center gap-1.5"><Icon size={16} aria-hidden="true" />{group.label}</span>
						<span class="plan-group-count">{group.count}</span>
					</button>
				{/each}
			</div>
			{#if plan.elements.length}
				<div class="plan-components" {@attach horizontalWheel} role="group" aria-label="Selected components">
					{#each plan.elements as id (id)}
						<button type="button" class="world-chip shrink-0" data-selected={id} aria-haspopup="dialog" onclick={() => onpart(id)}>{content.elementLabels[id]}</button>
					{/each}
				</div>
			{/if}
		</div>
		<div class="plan-actions">
			<label class="block">
				<span class="mb-1 block text-sm font-medium">Plan note</span>
				<textarea class="world-input block resize-none" rows="2" value={plan.note ?? ''} oninput={(event) => onnote(event.currentTarget.value)}></textarea>
			</label>
			<div class="flex flex-wrap gap-1.5">
				<button type="button" class="world-button" aria-label="Download picture (PNG)" title="Download picture (PNG)" onclick={onpng}><ImageDown size={16} aria-hidden="true" />Picture</button>
				<button type="button" class="world-button" aria-label="Download table (CSV)" title="Download table (CSV)" onclick={oncsv}><Table size={16} aria-hidden="true" />CSV</button>
				<button type="button" class="world-button" aria-label="Save plan file" title="Save plan file" onclick={onfile}><Download size={16} aria-hidden="true" />Save plan</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.plan-shelf-grid {
		display: grid;
		grid-template-columns: minmax(0, 1.25fr) minmax(17rem, 1fr);
		gap: clamp(14px, 3vw, 40px);
		align-items: start;
		padding-block: 3px;
	}
	.plan-groups { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
	.plan-group {
		display: grid;
		justify-content: start;
		gap: 4px;
		padding: 9px 10px;
		border: 0;
		background: var(--world-tile);
		text-align: left;
	}
	.plan-group:disabled { opacity: .48; cursor: default; }
	.plan-group-count { font-size: 1.35rem; font-weight: 720; font-variant-numeric: tabular-nums; }
	.plan-components { display: flex; gap: 5px; overflow-x: auto; overscroll-behavior-x: contain; margin-block-start: 4px; padding: 4px 3px; }
	.plan-components button, .plan-actions button { border: 0; background: var(--world-tile); }
	.plan-actions { display: grid; gap: 7px; }
	.plan-actions textarea { min-height: 48px; padding-block: 4px; }
	.plan-actions button { min-height: 34px; }
	.print-summary { border-top: 1px solid var(--world-hairline); padding-block-start: 15px; }
	.print-columns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; margin-block-start: 16px; }
	.print-group-heading { border-bottom: 1px solid var(--world-hairline); padding-bottom: 5px; color: var(--world-ink); font-weight: 650; }
	@media (max-width: 720px) {
		.plan-shelf-grid { grid-template-columns: minmax(0, 1fr); gap: 9px; }
		.plan-group { padding: 6px; }
		.plan-group :global(svg) { display: none; }
	}
</style>
