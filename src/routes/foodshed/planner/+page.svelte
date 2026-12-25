<!--
  Foodshed Planner — the picture of a foodshed is where the plan is made. Parts
  of the food system are picked in the picture, indicators, methods and data in
  the legend below it (or dragged onto a part), details open in a popover beside
  what was clicked, and the finished plan is that same board, to download or
  reopen later. The plan autosaves in the browser.
-->
<script>
	import { onDestroy, onMount, tick } from 'svelte';
	import { innerWidth } from 'svelte/reactivity/window';
	import X from '@lucide/svelte/icons/x';
	import CardList from '$lib/components/planner/CardList.svelte';
	import CardPopover from '$lib/components/planner/CardPopover.svelte';
	import FoodshedStage from '$lib/components/planner/FoodshedStage.svelte';
	import GoalPopover from '$lib/components/planner/GoalPopover.svelte';
	import GuideBar from '$lib/components/planner/GuideBar.svelte';
	import PartPopover from '$lib/components/planner/PartPopover.svelte';
	import PlanLegend from '$lib/components/planner/PlanLegend.svelte';
	import PlanMenu from '$lib/components/planner/PlanMenu.svelte';
	import PlannerPopover from '$lib/components/planner/PlannerPopover.svelte';
	import TitleBlock from '$lib/components/planner/TitleBlock.svelte';
	import ToolTray from '$lib/components/planner/ToolTray.svelte';
	import '$lib/styles/planner.css';
	import { SITE_NAME } from '$lib/navigation.js';
	import { recommendCards } from '$lib/planner/evidence.js';
	import { STEPS, stepCounts, stepIndex } from '$lib/planner/guide-steps.js';
	import {
		downloadPlanCsv,
		downloadPlanFile,
		downloadPlanPng,
		readPlanFile
	} from '$lib/planner/plan-download.js';
	import {
		addCard,
		canStorePlans,
		emptyPlan,
		findCard,
		hasChoices,
		linkCard,
		loadStoredPlan,
		normalisePlan,
		planTargets,
		removeCard,
		setCardNote,
		storePlan,
		toggleCardItem,
		toggleElement,
		unlinkCard
	} from '$lib/planner/plan.js';
	import { loadPlannerContent } from '$lib/planner/planner-data.js';

	let content = $state.raw(null);
	let loadError = $state('');
	let message = $state('');
	let plan = $state.raw(emptyPlan());
	let step = $state('system');
	// The one open popover: { key, type: 'part' | 'card' | 'goal' | 'all', id, selector, anchor }.
	let popover = $state.raw(null);
	let opened = 0;
	// The part pointed at in the picture, and the parts measured by the chip pointed at.
	let pointed = $state(null);
	let measured = $state.raw(null);
	// An indicator chip on its way to a part: { ref, x, y, over }.
	let dragged = $state.raw(null);
	// Nothing is stored before the user has changed something.
	let touched = $state(false);
	let stored = $state(true);
	let drawing = $state(false);
	let board;

	const sheet = $derived(step === 'plan');
	const spotlight = $derived(STEPS[stepIndex(step)].spotlight);
	const counts = $derived(content ? stepCounts(content, plan) : {});
	const hints = $derived(
		content ? Object.fromEntries(content.elements.map(({ id, short }) => [id, short])) : {}
	);
	const actor = $derived(content?.actorsById.get(plan.profile.actor));
	const recommended = $derived.by(() => {
		if (!content) return {};
		const indicators = plan.cards
			.map((card) => content.cardsById.get(card.ref))
			.filter((card) => card?.kind === 'indicator');
		return recommendCards(content, planTargets(content, plan), indicators, content.cards.length);
	});
	const badges = $derived.by(() => {
		const count = {};
		for (const card of plan.cards) {
			for (const id of card.targets) count[id] = (count[id] ?? 0) + 1;
		}
		return count;
	});
	const hot = $derived(
		measured ?? (popover?.type === 'card' ? (findCard(plan, popover.id)?.targets ?? []) : [])
	);
	// The indicator chips that measure the part pointed at, or the one being read about.
	const linked = $derived.by(() => {
		const part = pointed ?? (popover?.type === 'part' ? popover.id : null);
		return new Set(plan.cards.filter((card) => card.targets.includes(part)).map((card) => card.ref));
	});

	function leftOut(dropped) {
		return dropped
			? `${dropped} ${dropped === 1 ? 'choice is' : 'choices are'} no longer available and ${dropped === 1 ? 'was' : 'were'} left out.`
			: '';
	}

	onMount(async () => {
		stored = canStorePlans();
		try {
			content = await loadPlannerContent();
		} catch (error) {
			loadError = error.message;
			return;
		}
		const saved = loadStoredPlan();
		if (!saved) return;
		try {
			const restored = normalisePlan(saved, content);
			plan = restored.plan;
			message = leftOut(restored.dropped);
			if (hasChoices(restored.plan)) step = 'plan';
		} catch {
			message = 'The plan saved in this browser could not be restored.';
		}
	});

	// Autosave once typing or clicking has paused.
	$effect(() => {
		if (!touched) return;
		const latest = plan;
		const timer = setTimeout(() => storePlan(latest), 400);
		return () => clearTimeout(timer);
	});

	// Leaving within that pause must not lose the last change.
	function flush() {
		if (touched) storePlan(plan);
	}
	onDestroy(flush);

	function change(next) {
		plan = next;
		touched = true;
	}

	function goTo(id) {
		step = id;
		popover = null;
		measured = null;
	}

	async function openPopover(type, id, selector) {
		// What it is anchored to may only appear with the change just made.
		await tick();
		const anchor = document.querySelector(selector);
		if (anchor) popover = { key: ++opened, type, id, selector, anchor };
	}

	async function closePopover(key, refocus) {
		if (popover?.key !== key) return;
		const { selector } = popover;
		popover = null;
		if (!refocus) return;
		await tick();
		// A part's popover is anchored to its name plate, inside the part's button.
		const anchor = document.querySelector(selector);
		(anchor?.closest('[data-part]') ?? anchor)?.focus({ preventScroll: true });
	}

	function pickPart(id) {
		if (!content.elementsById.has(id)) return;
		// A part already in the plan opens again; it is removed from its popover.
		if (!plan.elements.includes(id)) change(toggleElement(plan, id));
		openPopover('part', id, `[data-stage] [data-part="${id}"] [data-anchor]`);
	}

	function pickCard(ref) {
		if (!findCard(plan, ref)) change(addCard(plan, ref));
		measured = null;
		openPopover('card', ref, `[data-tray] [data-chip="${ref}"]`);
	}

	const drag = {
		move(ref, x, y, over) {
			dragged = { ref, x, y, over: content.elementsById.has(over) ? over : null };
		},
		drop(ref, over) {
			dragged = null;
			if (!content.elementsById.has(over)) return;
			change(linkCard(plan, ref, over));
			popover = null;
		},
		end() {
			dragged = null;
		}
	};

	async function openPlan(file) {
		try {
			const restored = normalisePlan(await readPlanFile(file), content);
			change(restored.plan);
			message = leftOut(restored.dropped);
			goTo(hasChoices(restored.plan) ? 'plan' : 'system');
		} catch (error) {
			message = error.message;
		}
	}

	function startOver() {
		change(emptyPlan());
		message = '';
		goTo('system');
	}

	async function downloadImage() {
		popover = null;
		drawing = true;
		await tick();
		try {
			await downloadPlanPng(board, plan.title);
		} catch {
			message = 'The picture could not be created in this browser.';
		} finally {
			drawing = false;
		}
	}
</script>

<svelte:head>
	<title>Foodshed Planner · {SITE_NAME}</title>
</svelte:head>

<svelte:window onpagehide={flush} />

<div class="planner planner-world">
	<div bind:this={board} class="planner-board @container px-page">
		{#if loadError}
			<p class="py-6">Could not load the planner. {loadError}</p>
		{:else if !content}
			<p class="world-muted py-6">Loading the planner…</p>
		{:else}
			<div
				class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-3 @5xl:grid-cols-[minmax(0,17rem)_minmax(0,1fr)_auto]"
			>
				<div class="planner-title min-w-0">
					<TitleBlock
						{plan}
						{actor}
						ontitle={(title) => change({ ...plan, title })}
						ongoal={() => openPopover('goal', null, '[data-goal]')}
					/>
				</div>
				<div class="min-w-0 @max-5xl:col-span-2 @max-5xl:row-start-2" data-export="no">
					<GuideBar {step} {counts} onstep={goTo} />
				</div>
				<div class="@max-5xl:col-start-2 @max-5xl:row-start-1" data-export="no">
					<PlanMenu
						status={stored ? 'Saved in this browser' : 'Not saved: this browser blocks storage'}
						onopen={openPlan}
						onsave={() => downloadPlanFile(plan)}
						onreset={startOver}
					/>
				</div>
			</div>

			<div
				data-stage
				class={[
					'planner-stage relative min-w-0',
					sheet ? 'min-h-[480px]' : 'min-h-[420px]'
				]}
			>
				<div class="absolute inset-0 max-md:overflow-x-auto">
					<div class="h-full max-md:min-w-[860px]">
						<FoodshedStage
							labels={content.elementLabels}
							{hints}
							selected={plan.elements}
							{spotlight}
							{sheet}
							{hot}
							{badges}
							dropTarget={dragged?.over ?? null}
							onpick={pickPart}
							onhover={(id) => (pointed = id)}
						/>
					</div>
				</div>
				{#if message}
					<div
						class="absolute inset-x-0 top-0 mx-auto flex w-fit max-w-full items-center gap-2 rounded-lg bg-(--world-surface-strong) py-1 pr-1 pl-4"
						data-export="no"
					>
						<p role="alert" class="text-[15px]">{message}</p>
						<button
							type="button"
							aria-label="Dismiss message"
							class="world-icon-button"
							onclick={() => (message = '')}
						>
							<X size={16} aria-hidden="true" />
						</button>
					</div>
				{/if}
			</div>

			<div data-tray class="min-w-0">
				{#if sheet}
					<PlanLegend
						{content}
						{plan}
						{linked}
						{drawing}
						onpick={pickCard}
						onhot={(targets) => (measured = targets)}
						onpng={downloadImage}
						oncsv={() => downloadPlanCsv(content, plan)}
						onfile={() => downloadPlanFile(plan)}
					/>
				{:else}
					<ToolTray
						{content}
						{plan}
						{step}
						{recommended}
						{linked}
						{drag}
						onpick={pickCard}
						onall={(kind) => openPopover('all', kind, `[data-all="${kind}"]`)}
						onhot={(targets) => (measured = targets)}
					/>
				{/if}
			</div>
		{/if}
	</div>
</div>

{#each popover ? [popover] : [] as current (current.key)}
	{@const narrow = (innerWidth.current ?? 1280) < 768}
	<PlannerPopover
		anchor={current.anchor}
		label={current.type === 'part'
			? content.elementLabels[current.id]
			: current.type === 'card'
				? content.cardsById.get(current.id).label
				: current.type === 'goal'
					? 'What this plan is for'
					: 'All cards'}
		side={current.type === 'goal' || (current.type === 'part' && narrow)
			? 'bottom'
			: current.type === 'part'
				? 'right'
				: 'top'}
		align={current.type === 'goal' ? 'start' : 'center'}
		focusFirst={current.type === 'goal'}
		hidden={dragged !== null}
		onclose={(refocus) => closePopover(current.key, refocus)}
	>
		{#if current.type === 'part'}
			<PartPopover
				{content}
				{plan}
				id={current.id}
				onlink={(ref, on) =>
					change(on ? linkCard(plan, ref, current.id) : unlinkCard(plan, ref, current.id))}
				onremove={() => {
					change(toggleElement(plan, current.id));
					closePopover(current.key, true);
				}}
			/>
		{:else if current.type === 'card'}
			<CardPopover
				{content}
				{plan}
				id={current.id}
				onitem={(name) => change(toggleCardItem(plan, current.id, name))}
				onnote={(note) => change(setCardNote(plan, current.id, note))}
				onunlink={(target) => change(unlinkCard(plan, current.id, target))}
				oncompanion={(ref) =>
					findCard(plan, ref) ? pickCard(ref) : change(addCard(plan, ref))}
				onremove={() => {
					change(removeCard(plan, current.id));
					closePopover(current.key, true);
				}}
			/>
		{:else if current.type === 'goal'}
			<GoalPopover {content} {plan} onchange={change} />
		{:else}
			<CardList
				{content}
				{plan}
				kind={current.id}
				{drag}
				onpick={pickCard}
				onhot={(targets) => (measured = targets)}
			/>
		{/if}
	</PlannerPopover>
{/each}

{#if dragged}
	<div
		class="planner world-chip pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-full"
		style:left="{dragged.x}px"
		style:top="{dragged.y - 8}px"
		style:border-color="var(--world-ink)"
		style:background="var(--world-accent)"
		style:color="var(--world-accent-ink)"
		data-ghost
		aria-hidden="true"
	>
		{content.cardsById.get(dragged.ref).label}
	</div>
{/if}
