<!--
  GoalStep — what the plan is about: its name, its goal, the topics it concerns
  and who is planning.
-->
<script>
	import Check from '@lucide/svelte/icons/check';
	import { Input } from '$lib/components/ui/input';
	import * as Select from '$lib/components/ui/select';
	import { Textarea } from '$lib/components/ui/textarea';
	import { chooseActor, toggleTopic } from '$lib/planner/plan.js';

	let { content, plan, onchange } = $props();

	const NOT_SPECIFIED = 'none';
	const actorLabel = $derived(content.actorsById.get(plan.profile.actor)?.label);

	function setObjective(objective) {
		onchange({ ...plan, profile: { ...plan.profile, objective } });
	}
</script>

<div class="space-y-2">
	<label for="plan-name" class="field-label block">Plan name</label>
	<Input
		id="plan-name"
		class="h-12 rounded-md px-3 text-base md:text-base"
		placeholder="Name your plan"
		autocomplete="off"
		value={plan.title}
		oninput={(event) => onchange({ ...plan, title: event.currentTarget.value })}
	/>
</div>

<div class="space-y-2">
	<label for="plan-goal" class="field-label block">Goal</label>
	<Textarea
		id="plan-goal"
		rows={3}
		class="min-h-24 rounded-md px-3 py-2.5 text-base md:text-base"
		placeholder="In a sentence, what should it achieve?"
		value={plan.profile.objective}
		oninput={(event) => setObjective(event.currentTarget.value)}
	/>
</div>

<fieldset class="space-y-2">
	<legend class="field-label mb-2">It concerns</legend>
	<div class="flex flex-wrap gap-2">
		{#each content.topics as topic (topic.id)}
			{@const chosen = plan.profile.topics.includes(topic.id)}
			<button
				type="button"
				aria-pressed={chosen}
				onclick={() => onchange(toggleTopic(plan, topic.id))}
				class={[
					'flex min-h-11 cursor-pointer items-center gap-2 rounded-md border-l-[3px] px-3 py-2 text-left text-base transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
					chosen
						? 'border-(--planner-accent) bg-surface-tint-strong'
						: 'border-transparent bg-surface-tint hover:bg-surface-tint-strong/60'
				]}
			>
				{topic.label}
				{#if chosen}<Check size={18} class="shrink-0" aria-hidden="true" />{/if}
			</button>
		{/each}
	</div>
</fieldset>

<div class="space-y-2">
	<label for="plan-actor" class="field-label block">I am planning as (optional)</label>
	<Select.Root
		type="single"
		value={plan.profile.actor ?? NOT_SPECIFIED}
		onValueChange={(value) => onchange(chooseActor(plan, content, value))}
	>
		<Select.Trigger id="plan-actor" class="w-full text-base data-[size=default]:h-11">
			{actorLabel ?? 'Not specified'}
		</Select.Trigger>
		<Select.Content class="max-h-80 w-(--bits-select-anchor-width)">
			<Select.Item value={NOT_SPECIFIED} label="Not specified" class="min-h-11 text-base" />
			{#each content.actors as actor (actor.id)}
				<Select.Item value={actor.id} label={actor.label} class="min-h-11 text-base" />
			{/each}
		</Select.Content>
	</Select.Root>
</div>
