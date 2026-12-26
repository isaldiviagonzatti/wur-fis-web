<!--
  CardPopover — one indicator, method or data card of the plan: the parts it
  measures, the examples to pick, a note, the cards that go well with it, and
  taking it out again.
-->
<script>
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import X from '@lucide/svelte/icons/x';
	import SearchClearButton from '$lib/components/SearchClearButton.svelte';
	import { companionsFor } from '$lib/planner/evidence.js';
	import { ELEMENT_ICONS, KIND_ICONS } from '$lib/planner/element-icons.js';
	import { findCard } from '$lib/planner/plan.js';
	import { KIND_LABELS } from '$lib/planner/planner-data.js';

	const FILTER_ABOVE = 12;
	const COMPANIONS = { indicator: ['method', 'data'], method: ['data'], data: [] };

	let { content, plan, id, onitem, onnote, onlink, onunlink, oncompanion, onremove } = $props();

	let query = $state('');

	const card = $derived(content.cardsById.get(id));
	const chosen = $derived(findCard(plan, id));
	const Kind = $derived(KIND_ICONS[card.kind]);
	const items = $derived(
		card.items.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()))
	);
	const companions = $derived(companionsFor(content, card, COMPANIONS[card.kind]));
</script>

<div class="space-y-4">
	<div>
		<p class="world-muted flex items-center gap-2 text-sm">
			<Kind size={16} strokeWidth={1.5} aria-hidden="true" />{KIND_LABELS[card.kind]}
		</p>
		<h2 class="mt-1 text-lg leading-6 font-medium">{card.label}</h2>
		<p class="mt-2">{card.description}</p>
	</div>

	{#if card.kind === 'indicator'}
		<div>
			<h3 class="mb-2 text-sm font-medium">Measures</h3>
			{#if chosen?.targets.length}
				<ul class="flex flex-wrap gap-x-3 gap-y-1">
					{#each chosen.targets as target (target)}
						{@const Icon = ELEMENT_ICONS[target]}
						<li class="flex items-center gap-1 text-sm">
							{#if Icon}<Icon size={16} strokeWidth={1.5} aria-hidden="true" />{/if}
							{content.elementLabels[target]}
							<button
								type="button"
								class="world-icon-button"
								aria-label="Unlink from {content.elementLabels[target]}"
								onclick={() => onunlink(target)}
							>
								<X size={14} aria-hidden="true" />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<select
				aria-label="Link indicator to a part"
				class="world-input mt-2"
				onchange={(event) => {
					onlink(event.currentTarget.value);
					event.currentTarget.value = '';
				}}
			>
				<option value="" disabled selected>Link to a part…</option>
				{#each content.elements as element (element.id)}
					{#if !chosen?.targets.includes(element.id)}
						<option value={element.id}>
							{element.label}{plan.elements.includes(element.id) ? '' : ' (add to plan)'}
						</option>
					{/if}
				{/each}
			</select>
		</div>
	{/if}

	{#if card.items.length}
		<fieldset>
			<legend class="mb-2 text-sm font-medium">Pick specific ones</legend>
			{#if card.items.length > FILTER_ABOVE}
				<div class="relative mb-2">
					<input
						type="text"
						role="searchbox"
						aria-label="Filter examples"
						placeholder="Filter"
						autocomplete="off"
						class="world-input pr-10"
						bind:value={query}
					/>
					{#if query}<SearchClearButton onclick={() => (query = '')} />{/if}
				</div>
			{/if}
			<ul class="max-h-40 overflow-y-auto" data-examples>
				{#each items as item (item.name)}
					<li class="flex items-center gap-1">
						<label
							class="flex min-h-8 min-w-0 flex-1 cursor-pointer items-start gap-2 py-1 pl-0.5 text-sm pointer-coarse:min-h-10"
						>
							<input
								type="checkbox"
								class="mt-0.5 size-4 shrink-0 cursor-pointer accent-(--world-ink)"
								checked={chosen?.items.includes(item.name) ?? false}
								onchange={() => onitem(item.name)}
							/>
							<span class="min-w-0 wrap-break-word">{item.name}</span>
						</label>
						{#if item.url}
							<a
								href={item.url}
								target="_blank"
								rel="external noopener"
								aria-label="Open {item.name} (new tab)"
								class="world-icon-button"
							>
								<ExternalLink size={14} strokeWidth={1.5} aria-hidden="true" />
							</a>
						{/if}
					</li>
				{/each}
			</ul>
			{#if !items.length}
				<p class="world-muted text-sm">Nothing matches.</p>
			{/if}
		</fieldset>
	{/if}

	<label class="block">
		<span class="mb-2 block text-sm font-medium">Your note</span>
		<textarea
			rows="1"
			class="world-input field-sizing-content resize-none"
			value={chosen?.note ?? ''}
			oninput={(event) => onnote(event.currentTarget.value)}></textarea>
	</label>

	{#if companions.length}
		<div>
			<h3 class="mb-2 text-sm font-medium">Goes well with</h3>
			<ul class="flex flex-wrap gap-2">
				{#each companions as { entry } (entry.id)}
					{@const Icon = KIND_ICONS[entry.kind]}
					<li>
						<button
							type="button"
							class="world-chip"
							data-companion={entry.id}
							data-chosen={findCard(plan, entry.id) ? '' : undefined}
							onclick={() => oncompanion(entry.id)}
						>
							<Icon size={14} strokeWidth={1.5} class="shrink-0" aria-hidden="true" />
							<span class="sr-only">{KIND_LABELS[entry.kind]}: </span>{entry.label}
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	<button type="button" class="world-link" onclick={onremove}>Remove</button>
</div>
