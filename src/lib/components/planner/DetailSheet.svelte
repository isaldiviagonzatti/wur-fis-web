<!--
  DetailSheet — more about one element, card or zone, in a panel from the
  right. A card lists its examples, which can be ticked to record the ones the
  plan will use.
-->
<script>
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import X from '@lucide/svelte/icons/x';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { ELEMENT_ICONS, KIND_ICONS } from '$lib/planner/element-icons.js';
	import { findCard } from '$lib/planner/plan.js';
	import { KIND_LABELS } from '$lib/planner/planner-data.js';

	let {
		open = $bindable(false),
		content,
		target,
		plan,
		ontoggleelement,
		ontogglecard,
		ontoggleitem
	} = $props();

	const FIRST_ITEMS = 12;
	const CAPACITY_NOTES = [
		['evaluates', 'What it looks at'],
		['examples', 'Examples'],
		['not_sufficient', 'Not enough on its own']
	];

	// The target whose example list is unfolded; another target starts folded.
	let unfolded = $state.raw(null);

	const element = $derived(target?.type === 'element' ? content.elementsById.get(target.id) : null);
	const card = $derived(target?.type === 'card' ? content.cardsById.get(target.id) : null);
	const zone = $derived(
		target?.type === 'zone'
			? (content.zonesById.get(target.id) ?? content.subzonesById.get(target.id))
			: null
	);
	const entry = $derived(element ?? card ?? zone);
	const Icon = $derived(
		element ? ELEMENT_ICONS[element.id] : card ? KIND_ICONS[card.kind] : null
	);
	const chosenCard = $derived(card ? findCard(plan, card.id) : null);
	const inPlan = $derived(element ? plan.elements.includes(element.id) : Boolean(chosenCard));
	const showAll = $derived(unfolded === target);
	const items = $derived(
		card
			? card.items.filter(
					(item, i) => showAll || i < FIRST_ITEMS || chosenCard?.items.includes(item.name)
				)
			: []
	);
</script>

{#snippet source(text, doi)}
	{#if text || doi}
		<p class="text-sm text-muted-foreground">
			Source:
			{#if doi}
				<a
					href="https://doi.org/{doi}"
					target="_blank"
					rel="external noopener"
					class="underline underline-offset-2 hover:text-foreground">{text || doi}</a
				>
			{:else}
				{text}
			{/if}
		</p>
	{/if}
{/snippet}

<Dialog.Root bind:open>
	<Dialog.Content
		showCloseButton={false}
		class="planner top-0 right-0 left-auto flex h-dvh max-h-dvh w-full max-w-md translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 text-base duration-200 data-[state=closed]:slide-out-to-right data-[state=closed]:zoom-out-100 data-[state=open]:slide-in-from-right data-[state=open]:zoom-in-100 motion-reduce:animate-none! sm:max-w-md"
	>
		{#if entry}
			<div class="flex items-start gap-3 px-5 pt-5 pb-3">
				{#if Icon}<Icon size={28} strokeWidth={1.5} class="mt-0.5 shrink-0" aria-hidden="true" />{/if}
				<div class="min-w-0 flex-1">
					{#if card}<p class="field-label">{KIND_LABELS[card.kind]}</p>{/if}
					<Dialog.Title class="text-xl leading-snug font-semibold">{entry.label}</Dialog.Title>
				</div>
				<Dialog.Close
					class="-mt-1.5 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full outline-none hover:bg-surface-tint focus-visible:ring-2 focus-visible:ring-ring"
				>
					<X size={20} aria-hidden="true" />
					<span class="sr-only">Close</span>
				</Dialog.Close>
			</div>

			<div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-6">
				<Dialog.Description class="text-lg leading-snug text-foreground">
					{card ? card.description : entry.short}
				</Dialog.Description>

				{#if card}
					{#if card.items.length}
						<div>
							<h3 class="field-label">Examples</h3>
							<p class="mb-2 text-sm text-muted-foreground">Tick the ones you plan to use.</p>
							<ul>
								{#each items as item (item.name)}
									<li class="flex items-center gap-1">
										<label class="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 py-1.5">
											<input
												type="checkbox"
												class="size-5 shrink-0 cursor-pointer accent-(--primary)"
												checked={chosenCard?.items.includes(item.name) ?? false}
												onchange={() => ontoggleitem(card.id, item.name)}
											/>
											<span class="min-w-0 wrap-break-word">{item.name}</span>
										</label>
										{#if item.url}
											<a
												href={item.url}
												target="_blank"
												rel="external noopener"
												aria-label="Open {item.name} (new tab)"
												class="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface-tint"
											>
												<ExternalLink size={18} strokeWidth={1.5} aria-hidden="true" />
											</a>
										{/if}
									</li>
								{/each}
							</ul>
							{#if !showAll && card.items.length > items.length}
								<Button
									variant="outline"
									class="mt-2 h-11 cursor-pointer px-4 text-base"
									onclick={() => (unfolded = target)}
								>
									Show all ({card.items.length})
								</Button>
							{/if}
						</div>
					{/if}
				{:else}
					{#if entry.definition}
						<div class="space-y-1">
							<p class="leading-relaxed">{entry.definition}</p>
							{@render source(entry.source, entry.doi)}
						</div>
					{/if}
					{#if entry.items?.length}
						<div class="space-y-1">
							<h3 class="field-label">Includes</h3>
							<ul class="list-disc space-y-1 pl-5">
								{#each entry.items as item (item)}
									<li>{item}</li>
								{/each}
							</ul>
							{@render source(entry.items_source)}
						</div>
					{/if}
					{#each CAPACITY_NOTES as [field, heading] (field)}
						{#if entry[field]}
							<div class="space-y-1">
								<h3 class="field-label">{heading}</h3>
								<p class="leading-relaxed">{entry[field]}</p>
							</div>
						{/if}
					{/each}
					{#if entry.parts?.length}
						{#key entry.id}
							<details class="group">
								<summary
									class="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium"
								>
									<ChevronRight
										size={18}
										class="transition-transform group-open:rotate-90"
										aria-hidden="true"
									/>
									More
								</summary>
								<div class="space-y-3 pt-1">
									{#each entry.parts as part (part.label)}
										<div>
											<h3 class="font-semibold">{part.label}</h3>
											<p class="leading-relaxed">{part.text}</p>
										</div>
									{/each}
									{@render source(entry.parts_source)}
								</div>
							</details>
						{/key}
					{/if}
				{/if}
			</div>

			{#if element || card}
				<div class="bg-surface-tint px-5 py-4">
					<Button
						variant={inPlan ? 'outline' : 'default'}
						class="h-12 w-full cursor-pointer text-base"
						onclick={() => (element ? ontoggleelement(element.id) : ontogglecard(card.id))}
					>
						{inPlan ? 'Remove from plan' : 'Add to plan'}
					</Button>
				</div>
			{/if}
		{/if}
	</Dialog.Content>
</Dialog.Root>
