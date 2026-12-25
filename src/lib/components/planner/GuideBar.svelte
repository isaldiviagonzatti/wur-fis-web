<!--
  GuideBar — the six steps of the guide as a row of segments that fill up, the
  current step's question set large, with what to do in the picture, and Back
  and Next as round arrows either side of it. Each step has its colour: its segment, and the words of its
  question that say what it is about. The last step sums up the plan in numbers.
  A step only brings its part of the picture forward; everything stays usable
  in every step.
-->
<script>
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import { STEPS, stepIndex } from '$lib/planner/guide-steps.js';

	let { step, counts, onstep } = $props();

	const index = $derived(stepIndex(step));
	const current = $derived(STEPS[index]);
	const last = $derived(index === STEPS.length - 1);

	// The question around the words that carry the step's colour.
	const question = $derived.by(() => {
		const { question: text, mark } = current;
		const at = mark ? text.indexOf(mark) : -1;
		return at < 0 ? [text, '', ''] : [text.slice(0, at), mark, text.slice(at + mark.length)];
	});

	const summary = $derived(
		STEPS.slice(0, -1)
			.filter((entry) => counts[entry.id])
			.map((entry) => ({ id: entry.id, count: counts[entry.id], label: entry.label.toLowerCase() }))
	);
</script>

<div class="min-w-0">
	<nav aria-label="Steps">
		<ol class="mx-auto flex max-w-3xl gap-1.5">
			{#each STEPS as entry, i (entry.id)}
				<li class="min-w-0 flex-1">
					<button
						type="button"
						aria-current={entry.id === step ? 'step' : undefined}
						class={[
							'step w-full cursor-pointer pb-1 text-sm leading-4 pointer-coarse:min-h-10',
							i < index && 'done',
							entry.id !== step && 'world-muted'
						]}
						style:--hue={entry.hue}
						onclick={() => onstep(entry.id)}
					>
						<span class="segment" aria-hidden="true"></span>
						<span class={['block pt-2 text-balance max-sm:sr-only', entry.id === step && 'font-medium']}>
							{entry.label}
							{#if counts[entry.id]}
								<span class="world-muted font-normal tabular-nums">{counts[entry.id]}</span>
							{/if}
						</span>
					</button>
				</li>
			{/each}
		</ol>
	</nav>

	<div class="mx-auto mt-2 flex max-w-3xl items-center justify-center gap-3">
		<button
			type="button"
			aria-label="Back"
			title="Back"
			class={['turn', index === 0 && 'invisible']}
			disabled={index === 0}
			onclick={() => onstep(STEPS[index - 1].id)}
		>
			<ArrowLeft size={18} aria-hidden="true" />
		</button>
		<div class="min-w-0 flex-1 text-center" aria-live="polite" style:--hue={current.hue}>
			{#key current.id}
				<div class="say">
					<h2 class="text-[22px] leading-8 font-semibold tracking-tight text-balance @7xl:text-[26px]">
						{question[0]}{#if question[1]}<span class="marked">{question[1]}</span
							>{/if}{question[2]}
					</h2>
					{#if last && summary.length}
						<p class="flex flex-wrap items-baseline justify-center gap-x-4 text-sm">
							{#each summary as entry (entry.id)}
								<span>
									<span class="text-lg font-semibold tabular-nums">{entry.count}</span>
									<span class="world-muted">{entry.label}</span>
								</span>
							{/each}
						</p>
					{/if}
					<p class="world-muted text-sm text-balance">{current.hint}</p>
				</div>
			{/key}
		</div>
		<button
			type="button"
			aria-label="Next"
			title="Next"
			class={['turn next', last && 'invisible']}
			disabled={last}
			onclick={() => onstep(STEPS[index + 1].id)}
		>
			<ArrowRight size={18} aria-hidden="true" />
		</button>
	</div>
</div>

<style>
	.segment {
		display: block;
		height: 5px;
		border-radius: 3px;
		background: color-mix(in srgb, var(--world-ink) 16%, transparent);
		transition: background-color 250ms ease-out;
	}
	.step:hover .segment {
		background: color-mix(in srgb, var(--world-ink) 34%, transparent);
	}
	.step.done .segment {
		background: color-mix(in srgb, var(--world-ink) 60%, transparent);
	}
	.step[aria-current] .segment {
		background: var(--hue);
	}

	.marked {
		padding: 0 6px;
		margin: 0 -2px;
		border-radius: 6px;
		background: color-mix(in srgb, var(--hue) 36%, transparent);
		white-space: nowrap;
	}

	/* Back and Next, either side of the question. */
	.turn {
		display: grid;
		flex: none;
		place-items: center;
		width: 40px;
		height: 40px;
		border: 1px solid color-mix(in srgb, var(--world-text) 30%, transparent);
		border-radius: 50%;
		cursor: pointer;
		transition: background-color 150ms ease-out;
	}
	.turn:hover {
		background: var(--world-surface-strong);
	}
	.turn.next {
		border-color: var(--world-ink);
		background: var(--world-ink);
		color: #fff;
	}
	.turn.next:hover {
		background: color-mix(in srgb, var(--world-ink) 86%, #fff);
	}

	.say {
		animation: say 420ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
	}
	@keyframes say {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.say {
			animation: none;
		}
	}
</style>
