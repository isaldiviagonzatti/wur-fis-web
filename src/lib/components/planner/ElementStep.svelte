<!--
  ElementStep — the food-system elements a step offers, as tiles under their
  group headings.
-->
<script>
	import { ELEMENT_ICONS } from '$lib/planner/element-icons.js';
	import ChoiceTile from './ChoiceTile.svelte';
	import InfoButton from './InfoButton.svelte';

	let { content, groups, chosen, highlighted = null, ontoggle, onpoint, oninfo } = $props();

	const zoneLabel = (id) => (content.zonesById.get(id) ?? content.subzonesById.get(id))?.label;
</script>

{#snippet heading(level, text, infoId)}
	<div class="mb-2 flex min-h-11 items-center gap-1">
		<svelte:element
			this={level}
			class={level === 'h3' ? 'field-label' : 'text-base font-semibold text-foreground'}
		>
			{text}
		</svelte:element>
		{#if infoId}
			<InfoButton label={zoneLabel(infoId)} onclick={() => oninfo('zone', infoId)} />
		{/if}
	</div>
{/snippet}

{#each groups as group (group.id)}
	<div>
		{#if group.heading}{@render heading('h3', group.heading, group.infoId)}{/if}
		<div class="space-y-4">
			{#each group.sets as set (set.id)}
				<div>
					{#if set.heading && group.sets.length > 1}
						{@render heading('h4', set.heading, set.infoId)}
					{/if}
					<ul class="grid gap-3">
						{#each set.elements as element (element.id)}
							<li>
								<ChoiceTile
									label={element.label}
									detail={element.short}
									icon={ELEMENT_ICONS[element.id]}
									selected={chosen.includes(element.id)}
									highlighted={highlighted === element.id}
									onclick={() => ontoggle(element.id)}
									oninfo={() => oninfo('element', element.id)}
									onpoint={(on) => onpoint(on ? element.id : null)}
								/>
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		</div>
	</div>
{/each}
