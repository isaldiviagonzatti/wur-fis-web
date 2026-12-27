<!--
  TitleBlock — the title block of the map sheet: the plan's name, typed in
  place, and one line with what it is for and who is planning, which opens the
  goal popover. What is still empty is left out of the downloaded picture.
-->
<script>
	let { plan, actor = null, ontitle, ongoal } = $props();

	const objective = $derived(plan.profile.objective.trim());
</script>

<div class="min-w-0">
	<h1 class="world-title-heading uppercase">Foodshed planner</h1>
	<input
		type="text"
		aria-label="Plan name"
		placeholder="Plan name"
		autocomplete="off"
		class="world-title -mx-2 w-[calc(100%+1rem)] bg-transparent px-2 text-xl sm:text-2xl leading-9 font-semibold text-ellipsis"
		data-export={plan.title.trim() ? undefined : 'no'}
		value={plan.title}
		oninput={(event) => ontitle(event.currentTarget.value)}
	/>
	<button
		type="button"
		data-goal
		aria-haspopup="dialog"
		class="world-muted -mx-2 min-h-8 w-[calc(100%+1rem)] cursor-pointer px-2 py-1 text-left text-sm leading-5 hover:underline hover:underline-offset-4 pointer-coarse:min-h-10"
		data-export={objective || actor ? undefined : 'no'}
		onclick={ongoal}
	>
		{#if objective}
			<span class="wrap-break-word">{objective}</span>
		{:else}
			<span data-export="no">Add what this plan is for</span>
		{/if}
		{#if actor}
			<span data-export={objective ? undefined : 'no'}> · </span>
			<span>Planned as {actor.label}</span>
		{/if}
	</button>
</div>

<style>
	.world-title-heading {
		color: var(--world-ink);
		font-weight: 850;
		font-size: clamp(1.05rem, 2.25vw, 2.6rem);
		letter-spacing: -.035em;
		line-height: 1;
	}
</style>
