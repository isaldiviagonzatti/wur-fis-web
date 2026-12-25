<!--
  StepPanel — the frame of one step: its question, one line of help, the step's
  content, and Back and Next.
-->
<script>
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import { Button } from '$lib/components/ui/button';

	let { step, nextLabel = 'Next', onback = null, onnext, children } = $props();
</script>

<section aria-labelledby="step-question">
	<h2 id="step-question" tabindex="-1" class="text-2xl font-semibold tracking-tight outline-none">
		{step.question}
	</h2>
	<p class="mt-1 text-base text-muted-foreground">{step.help}</p>
	<div class="mt-6 space-y-8">
		{@render children()}
	</div>
	<div class="mt-8 flex items-center justify-between gap-3">
		{#if onback}
			<Button variant="ghost" class="h-11 cursor-pointer px-4 text-base" onclick={onback}>
				<ArrowLeft aria-hidden="true" />Back
			</Button>
		{:else}
			<span></span>
		{/if}
		<Button class="h-11 min-w-28 cursor-pointer px-5 text-base" onclick={onnext}>
			{nextLabel}<ArrowRight aria-hidden="true" />
		</Button>
	</div>
</section>
