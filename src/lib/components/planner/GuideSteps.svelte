<!--
  GuideSteps — the numbered steps of the guide, all open at any time. A step
  with choices shows how many. Narrow screens show one step at a time with
  arrows to the ones beside it.
-->
<script>
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { STEPS, stepIndex } from '$lib/planner/guide-steps.js';

	let { current, counts, onstep } = $props();

	const index = $derived(stepIndex(current));
	const arrow =
		'grid size-11 shrink-0 cursor-pointer place-items-center rounded-md bg-surface-tint outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-40';
</script>

{#snippet count(value)}
	{#if value}
		<span
			class="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-(--planner-accent) px-1.5 text-sm font-semibold text-brand"
		>
			{value}<span class="sr-only"> chosen</span>
		</span>
	{/if}
{/snippet}

<nav aria-label="Steps">
	<ol class="hidden items-stretch justify-between gap-2 lg:flex">
		{#each STEPS as step, i (step.id)}
			<li>
				<button
					type="button"
					aria-current={step.id === current ? 'step' : undefined}
					onclick={() => onstep(step.id)}
					class={[
						'flex min-h-12 cursor-pointer items-center gap-1.5 border-b-[3px] px-1 py-2 text-sm whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring xl:gap-2 xl:text-base',
						step.id === current
							? 'border-brand-accent font-semibold text-foreground'
							: 'border-transparent text-muted-foreground hover:text-foreground'
					]}
				>
					<span class="tabular-nums">{i + 1}</span>
					<span>{step.label}</span>
					{@render count(counts[step.id])}
				</button>
			</li>
		{/each}
	</ol>
	<div class="flex items-center gap-2 lg:hidden">
		<button
			type="button"
			aria-label="Previous step"
			class={arrow}
			disabled={index === 0}
			onclick={() => onstep(STEPS[index - 1].id)}
		>
			<ChevronLeft size={20} aria-hidden="true" />
		</button>
		<p class="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-2 text-base">
			<span class="text-muted-foreground">Step {index + 1} of {STEPS.length} ·</span>
			<span class="font-semibold">{STEPS[index].label}</span>
			{@render count(counts[current])}
		</p>
		<button
			type="button"
			aria-label="Next step"
			class={arrow}
			disabled={index === STEPS.length - 1}
			onclick={() => onstep(STEPS[index + 1].id)}
		>
			<ChevronRight size={20} aria-hidden="true" />
		</button>
	</div>
</nav>
