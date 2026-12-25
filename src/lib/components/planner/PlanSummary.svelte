<!--
  PlanSummary — the plan as a clean document: name, goal, the picture and what
  was chosen, with notes on the cards. Below it, elements that could be added
  and the ways to take the plan away. The image export draws the document.
-->
<script>
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Download from '@lucide/svelte/icons/download';
	import ImageDown from '@lucide/svelte/icons/image-down';
	import Table from '@lucide/svelte/icons/table';
	import { Button } from '$lib/components/ui/button';
	import { ELEMENT_ICONS } from '$lib/planner/element-icons.js';
	import { planSections } from '$lib/planner/guide-steps.js';
	import { downloadPlanCsv, downloadPlanFile, downloadPlanPng } from '$lib/planner/plan-download.js';
	import { setCardNote } from '$lib/planner/plan.js';
	import ChoiceTile from './ChoiceTile.svelte';
	import FoodshedScene from './FoodshedScene.svelte';

	let {
		content,
		plan,
		suggestions,
		onchange,
		onstep,
		onback,
		onadd,
		oninfo,
		onerror
	} = $props();

	let documentNode;
	let editingGoal = $state(false);
	let noting = $state(null);
	let drawing = $state(false);

	const sections = $derived(planSections(content, plan));
	const actor = $derived(content.actorsById.get(plan.profile.actor));

	const textButton =
		'min-h-11 cursor-pointer rounded-md px-3 text-sm font-medium underline-offset-4 hover:underline';
	const textField =
		'field-sizing-content w-full resize-none rounded-md bg-transparent outline-none placeholder:text-muted-foreground hover:bg-surface-tint focus-visible:bg-surface-tint focus-visible:ring-2 focus-visible:ring-ring';
	const download = 'h-12 cursor-pointer px-5 text-base';

	function setGoal(objective) {
		onchange({ ...plan, profile: { ...plan.profile, objective } });
	}

	// Enter finishes a one-line field instead of adding a line.
	function blurOnEnter(event) {
		if (event.key !== 'Enter') return;
		event.preventDefault();
		event.currentTarget.blur();
	}

	async function downloadImage() {
		drawing = true;
		try {
			await downloadPlanPng(documentNode, plan.title);
		} catch {
			onerror('The image could not be created in this browser.');
		} finally {
			drawing = false;
		}
	}
</script>

<div class="mx-auto w-full max-w-5xl">
	<h2 id="step-question" tabindex="-1" class="sr-only">Your plan</h2>

	<div bind:this={documentNode} data-plan-document class="space-y-8 py-2 sm:p-6">
		<header class="space-y-2">
			<textarea
				aria-label="Plan name"
				rows="1"
				placeholder="Untitled plan"
				class={[textField, 'text-3xl font-semibold tracking-tight']}
				value={plan.title}
				onkeydown={blurOnEnter}
				oninput={(event) => onchange({ ...plan, title: event.currentTarget.value })}
			></textarea>
			{#if plan.profile.objective || editingGoal}
				<textarea
					aria-label="Goal"
					rows="1"
					placeholder="In a sentence, what should it achieve?"
					class={[textField, 'text-lg leading-relaxed']}
					value={plan.profile.objective}
					onfocus={() => (editingGoal = true)}
					onblur={() => (editingGoal = false)}
					oninput={(event) => setGoal(event.currentTarget.value)}
				></textarea>
			{:else}
				<button
					type="button"
					data-export="no"
					class="min-h-11 cursor-pointer text-base font-medium underline underline-offset-4"
					onclick={() => onstep('goal')}
				>
					Add a goal
				</button>
			{/if}
			{#if actor}<p class="text-base text-muted-foreground">Planned as {actor.label}</p>{/if}
		</header>

		<div class="aspect-[16/10] w-full overflow-clip rounded-md bg-surface-tint">
			<FoodshedScene
				selected={plan.elements}
				selectable={[]}
				labels={content.elementLabels}
			/>
		</div>

		{#each sections as section (section.id)}
			<section aria-labelledby="section-{section.id}">
				<div class="mb-1 flex items-center justify-between gap-3">
					<h3 id="section-{section.id}" class="field-label">{section.label}</h3>
					<button
						type="button"
						data-export="no"
						aria-label="Edit {section.label}"
						class={textButton}
						onclick={() => onstep(section.step)}
					>
						Edit
					</button>
				</div>
				{#if !section.count}
					<p class="text-base text-muted-foreground">Nothing chosen yet.</p>
				{:else if section.elements}
					<ul class="flex flex-wrap gap-3">
						{#each section.elements as element (element.id)}
							{@const Icon = ELEMENT_ICONS[element.id]}
							<li>
								<button
									type="button"
									class="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border-l-[3px] border-(--planner-accent) bg-surface-tint py-2 pr-4 pl-3 text-base font-medium hover:bg-surface-tint-strong"
									onclick={() => oninfo('element', element.id)}
								>
									<Icon size={22} strokeWidth={1.5} aria-hidden="true" />
									{element.label}
								</button>
							</li>
						{/each}
					</ul>
				{:else}
					<ul class="space-y-3">
						{#each section.cards as { card, ref, items, note } (ref)}
							<li class="rounded-md border-l-[3px] border-(--planner-accent) bg-surface-tint px-4 py-2">
								<div class="flex flex-wrap items-start justify-between gap-x-3">
									<div class="min-w-0 flex-1">
										<button
											type="button"
											class="min-h-11 cursor-pointer text-left text-base font-medium underline-offset-4 hover:underline"
											onclick={() => oninfo('card', ref)}
										>
											{card.label}
										</button>
										{#if items.length}<p class="pb-1 text-sm">{items.join(', ')}</p>{/if}
									</div>
									{#if !note && noting !== ref}
										<button
											type="button"
											data-export="no"
											aria-label="Add a note to {card.label}"
											class={textButton}
											onclick={() => (noting = ref)}
										>
											Add a note
										</button>
									{/if}
								</div>
								{#if note || noting === ref}
									<textarea
										{@attach (node) => {
											if (noting === ref && !note) node.focus();
										}}
										aria-label="Note on {card.label}"
										rows="1"
										placeholder="Your note"
										class="mb-1 field-sizing-content min-h-11 w-full resize-none rounded-md bg-background px-3 py-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
										value={note}
										onfocus={() => (noting = ref)}
										onblur={() => (noting = null)}
										oninput={(event) => onchange(setCardNote(plan, ref, event.currentTarget.value))}
									></textarea>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{/each}
	</div>

	<div class="space-y-8 pt-8 sm:px-6">
		{#if suggestions.length}
			<section aria-labelledby="also-consider">
				<h3 id="also-consider" class="field-label mb-3">You could also consider</h3>
				<ul class="grid gap-3 md:grid-cols-3">
					{#each suggestions as { entry } (entry.id)}
						<li class="grid">
							<ChoiceTile
								add
								label={entry.label}
								detail={entry.short}
								icon={ELEMENT_ICONS[entry.id]}
								onclick={() => onadd(entry.id)}
								oninfo={() => oninfo('element', entry.id)}
							/>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<div class="space-y-3">
			<div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
				<Button class={download} disabled={drawing} onclick={downloadImage}>
					<ImageDown aria-hidden="true" />Download image
				</Button>
				<Button variant="outline" class={download} onclick={() => downloadPlanCsv(content, plan)}>
					<Table aria-hidden="true" />Download table
				</Button>
				<Button variant="outline" class={download} onclick={() => downloadPlanFile(plan)}>
					<Download aria-hidden="true" />Save plan file
				</Button>
			</div>
			<p class="text-sm text-muted-foreground">
				A plan file can be opened here again later, or shared with others.
			</p>
		</div>

		<Button variant="ghost" class="h-11 cursor-pointer px-4 text-base" onclick={onback}>
			<ArrowLeft aria-hidden="true" />Back
		</Button>
	</div>
</div>
