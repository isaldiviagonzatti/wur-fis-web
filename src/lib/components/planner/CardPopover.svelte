<!-- A chosen card, its examples, and the links it contributes to the plan. -->
<script>
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Check from '@lucide/svelte/icons/check';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import X from '@lucide/svelte/icons/x';
	import { companionsFor } from '$lib/planner/evidence.js';
	import { ELEMENT_ICONS, KIND_ICONS } from '$lib/planner/element-icons.js';
	import { findCard } from '$lib/planner/plan.js';

	const NEXT = { indicator: ['method', 'Methods', 'Add a method'], method: ['data', 'Data inputs', 'Add a data input'] };
	const UPSTREAM = { method: ['indicator', 'Indicators', 'Add indicator'], data: ['method', 'Methods', 'Add method'] };

	let {
		content,
		plan,
		id,
		method = null,
		onitem,
		onlink,
		onunlink,
		onopenpart,
		onconnect,
		ondisconnect,
		onconnectfrom = () => {},
		ondisconnectfrom = () => {},
		onopen,
		onremove
	} = $props();

	const card = $derived(content.cardsById.get(id));
	const chosen = $derived(findCard(plan, id));
	const Kind = $derived(KIND_ICONS[card.kind]);
	const disclosureContext = $derived({ id, method });
	let itemsOpen = $derived(Boolean(disclosureContext.method));
	const next = $derived(NEXT[card.kind]);
	const upstream = $derived(UPSTREAM[card.kind]);
	const connections = $derived(chosen?.links ?? []);
	const incoming = $derived(plan.cards.filter((entry) => entry.links?.includes(id)));
	const suggested = $derived(next ? companionsFor(content, card, [next[0]]).map(({ entry }) => entry) : []);
	const offered = $derived(
		next ? content.cards.filter((entry) => entry.kind === next[0] && !connections.includes(entry.id)).toSorted((a, b) => a.label.localeCompare(b.label)) : []
	);
	const ranked = $derived(suggested.filter((entry) => !connections.includes(entry.id)));
	const offeredSources = $derived(
		upstream
			? content.cards
					.filter((entry) => entry.kind === upstream[0] && !incoming.some((source) => source.ref === entry.id))
					.toSorted((a, b) => {
						const planOrder = Number(!findCard(plan, a.id)) - Number(!findCard(plan, b.id));
						return planOrder || a.label.localeCompare(b.label);
					})
			: []
	);
	const selectedCount = $derived(
		card.kind === 'data'
			? new Set([
					...(chosen?.items ?? []),
					...incoming.flatMap((entry) => entry.inputItems?.[id] ?? [])
				]).size
			: (chosen?.items?.length ?? 0)
	);

	function choose(event, apply) {
		const { value } = event.currentTarget;
		if (value) apply(value);
		event.currentTarget.value = '';
	}
</script>

{#snippet removeButton(label, remove)}
	<button type="button" class="world-icon-button picker-remove" aria-label={label} onclick={remove}>
		<X size={14} aria-hidden="true" />
	</button>
{/snippet}

<div class="space-y-4">
	<header class="pr-8">
		<h2 class="flex items-center gap-2 font-semibold"><Kind size={22} strokeWidth={1.5} class="shrink-0" aria-hidden="true" />{card.label}</h2>
		<p class="mt-2">{card.description}</p>
	</header>

	{#if card.kind === 'indicator'}
		<div>
			<h3 class="mb-1 text-sm font-medium">Measures</h3>
			<div class="world-input picker">
				{#each chosen?.targets ?? [] as target (target)}
					{@const Icon = ELEMENT_ICONS[target]}
					<span class="picker-tag">
						<button type="button" class="evidence-link inline-flex items-center gap-1" aria-haspopup="dialog" onclick={() => onopenpart(target)}>
							{#if Icon}<Icon size={15} strokeWidth={1.5} class="shrink-0" aria-hidden="true" />{/if}
							{content.elementLabels[target]}
						</button>
						{@render removeButton(`Unlink from ${content.elementLabels[target]}`, () => onunlink(target))}
					</span>
				{/each}
				<select aria-label="Link indicator to a part" onchange={(event) => choose(event, onlink)}>
					<option value="" disabled selected>Add a component</option>
					{#each content.elements as element (element.id)}
						{#if !chosen?.targets.includes(element.id)}
							<option value={element.id}>{element.label}</option>
						{/if}
					{/each}
				</select>
			</div>
		</div>
	{/if}

	{#if next}
		<div>
			<h3 class="mb-1 text-sm font-medium">{next[1]}</h3>
			<div class="world-input picker">
				{#each connections as ref (ref)}
					{@const label = content.cardsById.get(ref).label}
					<span class="picker-tag">
						<button type="button" class="evidence-link" onclick={() => onopen(ref, card.kind === 'method' ? id : null)}>{label}</button>
						{@render removeButton(`Unlink ${label}`, () => ondisconnect(ref))}
					</span>
				{/each}
				<select class="picker-select" aria-label={next[2]} disabled={!offered.length} onchange={(event) => choose(event, onconnect)}>
					<option value="" disabled selected>{next[2]}</option>
					{#if ranked.length}
						<optgroup label="Suggested">
							{#each ranked as entry (entry.id)}<option value={entry.id}>{entry.label}</option>{/each}
						</optgroup>
					{/if}
					<optgroup label={ranked.length ? 'Other options' : 'Library'}>
						{#each offered.filter((entry) => !ranked.some((item) => item.id === entry.id)) as entry (entry.id)}
							<option value={entry.id}>{entry.label}</option>
						{/each}
					</optgroup>
				</select>
			</div>
		</div>
	{/if}

	{#if upstream}
		<div>
			<h3 class="mb-1 text-sm font-medium">Used by</h3>
			<div class="world-input picker">
				{#each incoming as entry (entry.ref)}
					{@const label = content.cardsById.get(entry.ref).label}
					<span class="picker-tag">
						<button type="button" class="evidence-link" onclick={() => onopen(entry.ref)}>{label}</button>
						{@render removeButton(`Unlink ${label}`, () => ondisconnectfrom(entry.ref))}
					</span>
				{/each}
				{#if offeredSources.length}
					<select class="picker-select" aria-label={upstream[2]} onchange={(event) => choose(event, onconnectfrom)}>
						<option value="" disabled selected>{upstream[2]}</option>
						{#each offeredSources as entry (entry.id)}
							<option value={entry.id}>{entry.label}</option>
						{/each}
					</select>
				{:else if !incoming.length}
					<p class="world-muted px-1 text-sm">No {upstream[1].toLowerCase()} available.</p>
				{/if}
			</div>
		</div>
	{/if}

	{#if card.items.length}
		<details class="group" bind:open={itemsOpen}>
			<summary class="mb-2 flex min-h-8 cursor-pointer list-none items-start gap-1.5 text-sm font-medium pointer-coarse:min-h-10">
				<ChevronRight
					size={16}
					class="mt-0.5 shrink-0 transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none"
					aria-hidden="true"
				/>
				<span>{card.kind === 'data' ? 'Datasets' : 'Examples'}{selectedCount ? ` · ${selectedCount} selected` : ''}</span>
			</summary>
			{#if card.kind === 'data'}
				<div class="data-matrix" data-dataset-matrix>
					<table aria-label="Dataset inputs by method">
						<caption class="sr-only">Select dataset inputs for the plan or each linked method</caption>
						<colgroup>
							<col class="dataset-column" />
							<col class="plan-column" />
							{#each incoming as entry (entry.ref)}
								<col class="method-column" />
							{/each}
						</colgroup>
						<thead>
							<tr>
								<th scope="col">Dataset input</th>
								<th scope="col">Plan</th>
								{#each incoming as entry (entry.ref)}
									<th scope="col">{content.cardsById.get(entry.ref).label}</th>
								{/each}
							</tr>
						</thead>
						<tbody>
							{#each card.items as item (item.name)}
								{@const planSelected = chosen?.items?.includes(item.name) ?? false}
								<tr>
									<th scope="row">
										<span>{item.name}</span>
										{#if item.url}
											<a
												href={item.url}
												target="_blank"
												rel="external noopener"
												aria-label="Open {item.name} (new tab)"
												class="world-icon-button matrix-source-link"
											>
												<ExternalLink size={14} strokeWidth={1.5} aria-hidden="true" />
											</a>
										{/if}
									</th>
									<td>
										<label class={['matrix-check', { checked: planSelected }]}>
											<input
												type="checkbox"
												aria-label="{item.name} for plan"
												checked={planSelected}
												onchange={() => onitem(item.name, '')}
											/>
											{#if planSelected}<Check size={18} strokeWidth={2.2} aria-hidden="true" />{/if}
										</label>
									</td>
									{#each incoming as entry (entry.ref)}
										{@const label = content.cardsById.get(entry.ref).label}
										{@const selected = entry.inputItems?.[id]?.includes(item.name) ?? false}
										<td>
											<label class={['matrix-check', { checked: selected }]}>
												<input
													type="checkbox"
													aria-label="{item.name} for {label}"
													checked={selected}
													onchange={() => onitem(item.name, entry.ref)}
												/>
											{#if selected}<Check size={18} strokeWidth={2.2} aria-hidden="true" />{/if}
											</label>
										</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<ul class="max-h-40 overflow-y-auto" data-examples>
					{#each card.items as item (item.name)}
						<li class="flex items-center gap-1">
							<label
								class="flex min-h-8 min-w-0 flex-1 cursor-pointer items-start gap-2 py-1 pl-0.5 text-sm pointer-coarse:min-h-10"
							>
								<input
									type="checkbox"
									class="mt-0.5 size-4 shrink-0 cursor-pointer accent-(--world-ink)"
									checked={chosen?.items?.includes(item.name) ?? false}
									onchange={() => onitem(item.name, '')}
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
			{/if}
		</details>
	{/if}

	{#if chosen?.note}
		<details>
			<summary class="cursor-pointer text-sm font-medium">Saved card note</summary>
			<p class="world-muted mt-1 text-sm whitespace-pre-wrap">{chosen.note}</p>
		</details>
	{/if}

	<button type="button" class="world-link" onclick={onremove}>Remove</button>
</div>

<style>
	.picker {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
		padding: 4px 6px;
	}
	.picker-tag {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		max-width: 100%;
		padding-inline-start: 7px;
		background: var(--world-surface-strong);
		font-size: 13px;
	}
	button.picker-remove { min-width: 26px; min-height: 32px; }
	.picker select {
		flex: 1 1 10rem;
		max-width: 100%;
		min-width: 0;
		min-height: 34px;
		padding-inline: 5px;
		font-size: 14px;
		cursor: pointer;
	}
	.evidence-link {
		text-align: left;
		border-radius: 2px;
		transition: background-color 150ms ease-out, color 150ms ease-out;
		cursor: pointer;
	}
	.evidence-link:hover {
		background: var(--world-surface);
		color: var(--world-ink);
	}
	.data-matrix {
		--dataset-width: clamp(8rem, 38vw, 11rem);
		--plan-width: 3.75rem;
		--method-width: 7rem;
		max-height: 16rem;
		max-width: 100%;
		overflow: auto;
		scroll-padding-inline-start: var(--dataset-width);
		background: var(--world-surface);
	}
	.data-matrix table {
		width: max-content;
		min-width: 100%;
		table-layout: fixed;
		border-collapse: separate;
		border-spacing: 0;
		font-size: 13px;
	}
	.data-matrix .dataset-column { width: var(--dataset-width); }
	.data-matrix .plan-column { width: var(--plan-width); }
	.data-matrix .method-column { width: var(--method-width); }
	.data-matrix th,
	.data-matrix td {
		border-block-end: 1px solid var(--world-hairline);
		border-inline-end: 1px solid var(--world-hairline);
	}
	.data-matrix thead th {
		position: sticky;
		top: 0;
		z-index: 2;
		padding: 7px 8px;
		background: var(--world-surface-strong);
		font-weight: 500;
		text-align: center;
		vertical-align: middle;
		overflow-wrap: anywhere;
	}
	.data-matrix thead th:first-child {
		left: 0;
		z-index: 3;
		text-align: left;
	}
	.data-matrix tbody th {
		position: sticky;
		left: 0;
		z-index: 1;
		padding: 5px 8px;
		background: var(--world-surface);
		font-weight: 400;
		text-align: left;
		vertical-align: middle;
	}
	.data-matrix tbody th span { overflow-wrap: anywhere; }
	.data-matrix .matrix-source-link { min-width: 28px; min-height: 28px; }
	.data-matrix td {
		position: relative;
		height: 36px;
		padding: 0;
	}
	.matrix-check {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.matrix-check:hover:not(.checked) {
		background: color-mix(in srgb, var(--world-text) 7%, var(--world-surface));
	}
	.matrix-check input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.matrix-check.checked {
		background: var(--world-ink);
		color: var(--world-accent-ink);
	}
	.matrix-check:has(input:focus-visible) {
		outline: 2px solid var(--world-ink);
		outline-offset: -3px;
	}
</style>
