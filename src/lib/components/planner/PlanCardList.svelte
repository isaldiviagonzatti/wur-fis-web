<!-- Selected cards and their connections, used in the plan dialogs and the PNG. -->
<script>
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	let { content, cards, plan = null, onpick = null } = $props();
</script>

{#snippet cardLink(label, activate, ref = null)}
	<button type="button" class="plan-card-link" data-chip={ref} aria-haspopup="dialog" onclick={activate}>
		<span>{label}</span><ChevronRight size={14} class="shrink-0" aria-hidden="true" />
	</button>
{/snippet}

<ul class="plan-card-list">
	{#each cards as { card, ref, items, note, targets, links = [], inputItems = {} } (ref)}
		<li data-row={ref}>
			{#if onpick}
				{@render cardLink(card.label, () => onpick(ref), ref)}
			{:else}
				<h4 class="font-semibold">{card.label}</h4>
			{/if}
			{#if targets.length}
				<p class="world-muted text-sm">Measures · {targets.map((id) => content.elementLabels[id]).join(', ')}</p>
			{/if}
			{#if onpick}
				{@const sources = plan.cards.filter((entry) => entry.links?.includes(ref))}
				{#if sources.length}
					<div class="plan-used-by text-sm">
						<span class="world-muted">Used by</span>
						{#each sources as source (source.ref)}
							{@render cardLink(content.cardsById.get(source.ref).label, () => onpick(source.ref))}
						{/each}
					</div>
				{/if}
			{:else}
				{#if items.length}<p class="text-sm">{items.join(', ')}</p>{/if}
				{#if links.length}
					<p class="text-sm">
						<span class="world-muted">{card.kind === 'indicator' ? 'Methods' : 'Data inputs'} · </span>
						{links.map((id) => {
							const label = content.cardsById.get(id).label;
							return inputItems[id]?.length ? `${label} (${inputItems[id].join(', ')})` : label;
						}).join('; ')}
					</p>
				{/if}
				{#if note}<p class="world-muted text-sm whitespace-pre-line">{note}</p>{/if}
			{/if}
		</li>
	{/each}
</ul>

<style>
	.plan-card-list > li {
		display: grid;
		gap: 3px;
		padding-block: 9px;
		overflow-wrap: anywhere;
	}
	.plan-card-list > li + li { border-top: 1px solid var(--world-hairline); }
	.plan-used-by { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; }
	.plan-card-link { display: inline-flex; align-items: center; gap: 3px; max-width: 100%; color: var(--world-ink); cursor: pointer; text-align: left; }
	.plan-card-link:hover { color: var(--world-text); }
	.plan-card-list > li > .plan-card-link { justify-self: start; font-weight: 650; }
</style>
