<!-- Plan directly on the foodshed, with one optional shelf and autosave. -->
<script>
	import { onDestroy, onMount, tick } from 'svelte';
	import { innerWidth } from 'svelte/reactivity/window';
	import X from '@lucide/svelte/icons/x';
	import CardList from '$lib/components/planner/CardList.svelte';
	import CardPopover from '$lib/components/planner/CardPopover.svelte';
	import FoodshedStage from '$lib/components/planner/FoodshedStage.svelte';
	import GoalPopover from '$lib/components/planner/GoalPopover.svelte';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Library from '@lucide/svelte/icons/library';
	import MapIcon from '@lucide/svelte/icons/map';
	import Notebook from '@lucide/svelte/icons/notebook';
	import { atmosphere, reveal, floatingGrain } from '$lib/planner/reveal.js';
	import PartPopover from '$lib/components/planner/PartPopover.svelte';
	import PlanLegend from '$lib/components/planner/PlanLegend.svelte';
	import PlanMenu from '$lib/components/planner/PlanMenu.svelte';
	import PlannerPopover from '$lib/components/planner/PlannerPopover.svelte';
	import TitleBlock from '$lib/components/planner/TitleBlock.svelte';
	import ToolTray from '$lib/components/planner/ToolTray.svelte';
	import '$lib/styles/planner.css';
	import { SITE_NAME } from '$lib/navigation.js';
	import { recommendCards } from '$lib/planner/evidence.js';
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

	const tools = [
		{ id: 'parts', label: 'Map key', icon: MapIcon },
		{ id: 'library', label: 'Library', icon: Library },
		{ id: 'plan', label: 'Your plan', icon: Notebook }
	];
	const zones = [
		{ id: 'activities', label: 'Food system' },
		{ id: 'food_security', label: 'Food security outcomes' },
		{ id: 'outcomes', label: 'Other outcomes' },
		{ id: 'drivers', label: 'Change and risk' },
		{ id: 'resilience', label: 'Ways to cope' }
	];

	let content = $state.raw(null);
	let loadError = $state('');
	let message = $state('');
	let plan = $state.raw(emptyPlan());
	let revealing = $state(true);
	// The one open popover: { key, type: 'part' | 'card' | 'goal' | 'all', id, selector, anchor }.
	let popover = $state.raw(null);
	let opened = 0;
	// The part pointed at in the picture, and the parts measured by the chip pointed at.
	let pointed = $state(null);
	let measured = $state.raw(null);
	// An indicator chip on its way to a part: { ref, x, y, over }.
	let dragged = $state.raw(null);
	// Nothing is stored before the user has changed something.
	let touched = false;
	let saveTimer;
	let stored = $state(true);
	let drawing = $state(false);
	let board;
	let panel = $state(null);
	const total = $derived(plan.elements.length + plan.cards.length);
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
		const saved = loadStoredPlan();
		try {
			content = await loadPlannerContent();
		} catch (error) {
			loadError = error.message;
			return;
		}
		if (!saved) return;
		try {
			const restored = normalisePlan(saved, content);
			plan = restored.plan;
			message = leftOut(restored.dropped);
			revealing = !(hasChoices(plan) || plan.title.trim() || plan.profile.objective.trim());
		} catch {
			message = 'The plan saved in this browser could not be restored.';
		}
	});

	// Save pending edits even when the visitor navigates away during the debounce.
	function flush() {
		clearTimeout(saveTimer);
		if (touched) storePlan(plan);
		touched = false;
	}
	onDestroy(flush);

	function change(next) {
		plan = next;
		touched = true;
		clearTimeout(saveTimer);
		saveTimer = setTimeout(flush, 400);
	}

	function enter() {
		revealing = false;
	}

	function showPanel(next) {
		panel = next;
		pointed = null;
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

	function pickPart(id, selector) {
		if (!content.elementsById.has(id)) return;
		// A part already in the plan opens again; it is removed from its popover.
		if (!plan.elements.includes(id)) change(toggleElement(plan, id));
		openPopover('part', id, selector ?? `[data-stage] [data-part="${id}"] [data-anchor]`);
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
			showPanel(null);
		} catch (error) {
			message = error.message;
		}
	}

	function startOver() {
		change(emptyPlan());
		message = '';
		showPanel(null);
		revealing = true;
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
	<div
		{@attach (node) => { board = node; }}
		role="region"
		aria-label="Foodshed planner"
		class="planner-board @container"
		data-opening={revealing ? '' : undefined}
	>
		<canvas class="dust" aria-hidden="true" data-export="no" {@attach atmosphere}></canvas>
		{#if loadError}
			<p class="m-auto">Could not load the planner. {loadError}</p>
		{:else if !content}
			<p class="world-muted m-auto">Loading the planner…</p>
		{:else}
			<div class="planner-stage" data-stage inert={revealing}>
				<div class="stage-frame">
					<FoodshedStage
						labels={content.elementLabels}
						guidance={{
							drivers: content.zonesById.get('drivers').short,
							resilience: content.zonesById.get('resilience').short,
							security: content.subzonesById.get('food_security').short,
							outcomes: content.zonesById.get('outcomes').short
						}}
						{hints}
						selected={plan.elements}
						sheet={drawing}
						compact={(innerWidth.current ?? 1200) < 730}
						{hot}
						{badges}
						dropTarget={dragged?.over ?? null}
						onpick={pickPart}
						onhover={(id) => (pointed = id)}
					/>
				</div>
			</div>
			{#if revealing}
				<canvas data-reveal aria-hidden="true" {@attach (node) => reveal(node, enter)}></canvas>
				<button type="button" class="pickup" data-place aria-label="Place the grain in the circle, then use arrow keys to explore"></button>
				<div class="invitation" aria-live="polite">
					<p class="first-prompt">Drag the grain into the dashed circle</p>
					<p class="next-prompt">Sweep around the edges to reveal your foodshed</p>
					<button type="button" data-skip onclick={enter}>Skip to planner <ArrowRight size={14} /></button>
				</div>
			{:else}
				<button type="button" class="floating-grain" data-export="no"
					aria-label="Move maize grain with arrow keys or drag to turn it" {@attach floatingGrain}>
					<canvas width="112" height="112" aria-hidden="true"></canvas>
				</button>
				<div class="planner-tools">
					<div class="planner-title min-w-0">
						<TitleBlock
							{plan}
							{actor}
							ontitle={(title) => change({ ...plan, title })}
							ongoal={() => openPopover('goal', null, '[data-goal]')}
						/>
					</div>
					<div data-export="no">
						<PlanMenu
							status={stored ? 'Saved in this browser' : 'Storage unavailable'}
							onopen={openPlan}
							onsave={() => downloadPlanFile(plan)}
							onreset={startOver}
						/>
					</div>
				</div>
				<div class="planner-dock" data-export="no">
					{#if !panel && !plan.elements.length}
						<p class="map-hint">Choose a place or symbol to begin your plan</p>
					{/if}
					<div role="group" aria-label="Planner tools">
						{#each tools as tool (tool.id)}
							<button
								type="button"
								data-open={tool.id}
								aria-expanded={panel === tool.id}
								onclick={() => showPanel(panel === tool.id ? null : tool.id)}
							>
								<tool.icon size={16} strokeWidth={1.6} aria-hidden="true" />
								{tool.label}
								{#if tool.id === 'plan' && total}
									<span>{total}</span>
								{/if}
							</button>
						{/each}
					</div>
				</div>
				{#if panel}
					<div data-tray class="planner-shelf">
						<button type="button" class="world-icon-button" data-export="no" data-close-panel aria-label="Close panel" onclick={() => showPanel(null)}>
							<X size={18} />
						</button>
						{#if panel === 'parts'}
							<div class="grid gap-5 @4xl:grid-cols-5">
								{#each zones as zone (zone.id)}
									<section>
										<h2 class="mb-2 font-medium">{zone.label}</h2>
										<div class="flex flex-wrap gap-2">
											{#each content.elements.filter((item) => (item.subzone === 'food_security' ? 'food_security' : item.id === 'disturbances' ? 'drivers' : item.zone) === zone.id) as element (element.id)}
												<button
													type="button"
													class="world-chip"
													data-pick={element.id}
													aria-pressed={plan.elements.includes(element.id)}
													onclick={() => pickPart(element.id, `[data-pick="${element.id}"]`)}
												>{element.label}</button>
											{/each}
										</div>
									</section>
								{/each}
							</div>
						{:else if panel === 'plan'}
							<div data-export="no" class="flex flex-wrap gap-2">
								{#each plan.elements as id (id)}
									<button type="button" class="world-chip" data-selected={id}
										onclick={() => pickPart(id, `[data-selected="${id}"]`)}>
										{content.elementLabels[id]}
									</button>
								{/each}
							</div>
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
			{/if}
			{#if message}
				<div class="planner-message" data-export="no">
					<p role="alert" class="text-[15px]">{message}</p>
					<button type="button" aria-label="Dismiss message" class="world-icon-button" onclick={() => (message = '')}>
						<X size={16} aria-hidden="true" />
					</button>
				</div>
			{/if}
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
				onlink={(target) => change(linkCard(plan, current.id, target))}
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
