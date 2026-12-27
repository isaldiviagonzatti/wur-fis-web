<!-- Plan directly on the foodshed, with one optional shelf and autosave. -->
<script>
	import { onDestroy, onMount, tick } from 'svelte';
	import { innerWidth } from 'svelte/reactivity/window';
	import X from '@lucide/svelte/icons/x';
	import CardPopover from '$lib/components/planner/CardPopover.svelte';
	import FoodshedStage from '$lib/components/planner/FoodshedStage.svelte';
	import GoalPopover from '$lib/components/planner/GoalPopover.svelte';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Library from '@lucide/svelte/icons/library';
	import Notebook from '@lucide/svelte/icons/notebook';
	import { atmosphere, reveal, floatingGrain } from '$lib/planner/reveal.js';
	import PartPopover from '$lib/components/planner/PartPopover.svelte';
	import PlanCardList from '$lib/components/planner/PlanCardList.svelte';
	import PlanLegend from '$lib/components/planner/PlanLegend.svelte';
	import PlanMenu from '$lib/components/planner/PlanMenu.svelte';
	import PlannerPopover from '$lib/components/planner/PlannerPopover.svelte';
	import TitleBlock from '$lib/components/planner/TitleBlock.svelte';
	import ToolTray from '$lib/components/planner/ToolTray.svelte';
	import '$lib/styles/planner.css';
	import { SITE_NAME } from '$lib/navigation.js';
	import { planSections } from '$lib/planner/guide-steps.js';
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
		linkEvidence,
		loadStoredPlan,
		normalisePlan,
		removeCard,
		storePlan,
		toggleCardItem,
		toggleElement,
		toggleMethodInputItem,
		unlinkEvidence,
		unlinkCard
	} from '$lib/planner/plan.js';
	import { loadPlannerContent } from '$lib/planner/planner-data.js';

	const tools = [
		{ id: 'library', label: 'Library', icon: Library },
		{ id: 'plan', label: 'Your plan', icon: Notebook }
	];

	let content = $state.raw(null);
	let loadError = $state('');
	let message = $state('');
	let plan = $state.raw(emptyPlan());
	let revealing = $state(true);
	// Linked reading cards carry their parent so readers can return to it.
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
	const planGroups = $derived(content ? planSections(content, plan).filter((section) => section.kind) : []);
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

	async function openPopover(type, id, selector, { method = null, parent = null, flip = false } = {}) {
		const focused = document.activeElement;
		// Shelf controls can move when a selection changes.
		await tick();
		const rootSelector = parent?.selector ?? selector;
		const anchor = parent?.anchor ?? document.querySelector(rootSelector) ?? focused;
		popover = { key: ++opened, type, id, selector: rootSelector, anchor, method, parent, flip };
	}

	function backToParent(parent) {
		while (parent?.type === 'card' && !findCard(plan, parent.id)) parent = parent.parent;
		if (parent) popover = { ...parent, key: ++opened, flip: false };
		else if (popover) closePopover(popover.key, true);
	}

	function popoverLabel(entry) {
		switch (entry.type) {
			case 'part': return content.elementLabels[entry.id];
			case 'card': return content.cardsById.get(entry.id).label;
			case 'plan-cards': return planGroups.find((group) => group.kind === entry.id).label;
			default: return 'What this plan is for';
		}
	}

	async function closePopover(key, refocus) {
		if (popover?.key !== key) return;
		const { selector, anchor: previousAnchor } = popover;
		popover = null;
		if (!refocus) return;
		await tick();
		// A part's popover is anchored to its name plate, inside the part's button.
		const anchor = document.querySelector(selector) ?? previousAnchor;
		(anchor?.closest('[data-part]') ?? anchor)?.focus({ preventScroll: true });
	}

	function pickPart(id, { selector, parent = null, flip = false } = {}) {
		if (!content.elementsById.has(id)) return;
		if (parent?.parent?.type === 'part' && parent.parent.id === id) {
			backToParent(parent.parent);
			return;
		}
		// A part already in the plan opens again; it is removed from its popover.
		if (!plan.elements.includes(id)) change(toggleElement(plan, id));
		openPopover('part', id, selector ?? `[data-stage] [data-part="${id}"] [data-anchor]`, { parent, flip });
	}

	function pickCard(ref, method = null, parent = null) {
		if (parent?.parent?.type === 'card' && parent.parent.id === ref && parent.parent.method === method) {
			backToParent(parent.parent);
			return;
		}
		if (!findCard(plan, ref)) change(addCard(plan, ref));
		measured = null;
		openPopover('card', ref, `[data-tray] [data-chip="${ref}"]`, { method, parent });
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
		if (drawing) return;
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
						onpick={(id) => pickPart(id, { flip: true })}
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
							storageUnavailable={!stored}
							onopen={openPlan}
							onsave={() => downloadPlanFile(plan)}
							onreset={startOver}
						/>
					</div>
				</div>
				<div class="planner-dock" data-export="no">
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
					<div data-tray={panel} class="planner-shelf">
						<button type="button" class="world-icon-button" data-export="no" data-close-panel aria-label="Close panel" onclick={() => showPanel(null)}>
							<X size={18} />
						</button>
						{#if panel === 'plan'}
							<PlanLegend
								{content}
								{plan}
								groups={planGroups}
								{drawing}
								ongroup={(kind) => openPopover('plan-cards', kind, `[data-plan-group="${kind}"]`)}
								onpart={(id) => pickPart(id, { selector: `[data-selected="${id}"]` })}
								onnote={(note) => change({ ...plan, note })}
								onpng={downloadImage}
								oncsv={() => downloadPlanCsv(content, plan)}
								onfile={() => downloadPlanFile(plan)}
							/>
						{:else}
							<ToolTray
								{content}
								{plan}
								{linked}
								{drag}
								onpick={pickCard}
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
	<PlannerPopover
		anchor={current.anchor}
		label={popoverLabel(current)}
		backLabel={current.parent ? popoverLabel(current.parent) : null}
		onback={current.parent ? () => backToParent(current.parent) : null}
		side="bottom"
		align="start"
		focusFirst={current.type === 'goal'}
		centered={current.type !== 'goal'}
		flip={current.flip}
		cardKind={current.type === 'card' ? content.cardsById.get(current.id).kind : null}
		onclose={(refocus) => closePopover(current.key, refocus)}
	>
		{#if current.type === 'part'}
			<PartPopover
				{content}
				{plan}
				id={current.id}
				onindicator={(ref) => {
					change(linkCard(plan, ref, current.id));
					pickCard(ref, null, current);
				}}
				onremove={() => {
					change(toggleElement(plan, current.id));
					if (current.parent) backToParent(current.parent);
					else closePopover(current.key, true);
				}}
			/>
		{:else if current.type === 'card'}
			<CardPopover
				{content}
				{plan}
				id={current.id}
				method={current.method}
				onitem={(name, method) => change(method
					? toggleMethodInputItem(plan, content, method, current.id, name)
					: toggleCardItem(plan, current.id, name))}
				onlink={(target) => {
					change(linkCard(plan, current.id, target));
					pickPart(target, { parent: current });
				}}
				onunlink={(target) => change(unlinkCard(plan, current.id, target))}
				onopenpart={(target) => pickPart(target, { parent: current })}
				onconnect={(ref) => {
					const next = linkEvidence(plan, content, current.id, ref);
					if (next === plan) return;
					change(next);
					pickCard(ref, content.cardsById.get(current.id).kind === 'method' ? current.id : null, current);
				}}
				ondisconnect={(ref) => change(unlinkEvidence(plan, current.id, ref))}
				onconnectfrom={(ref) => {
					const withSource = addCard(plan, ref);
					const next = linkEvidence(withSource, content, ref, current.id);
					if (next !== withSource) change(next);
				}}
				ondisconnectfrom={(ref) => change(unlinkEvidence(plan, ref, current.id))}
				onopen={(ref, method) => pickCard(ref, method, current)}
				onremove={() => {
					change(removeCard(plan, current.id));
					if (current.parent) backToParent(current.parent);
					else closePopover(current.key, true);
				}}
			/>
		{:else if current.type === 'plan-cards'}
			{@const group = planGroups.find((entry) => entry.kind === current.id)}
			<h2 class="pr-8 font-semibold">{group.label}</h2>
			{#if group.count}
				<PlanCardList {content} {plan} cards={group.cards} onpick={(ref) => pickCard(ref, null, current)} />
			{:else}
				<p class="world-muted mt-2 text-sm">None selected.</p>
			{/if}
		{:else}
			<GoalPopover {content} {plan} onchange={change} />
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
