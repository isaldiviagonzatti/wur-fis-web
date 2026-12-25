<!--
  GoalPopover — what the plan is for: the objective, who is planning and the
  topics it concerns.
-->
<script>
	import { chooseActor, toggleTopic } from '$lib/planner/plan.js';

	let { content, plan, onchange } = $props();

	function setObjective(objective) {
		onchange({ ...plan, profile: { ...plan.profile, objective } });
	}

	function setActor(id) {
		onchange(chooseActor(plan, content, plan.profile.actor === id ? null : id));
	}
</script>

<div class="space-y-4">
	<label class="block">
		<span class="mb-2 block text-sm font-medium">What this plan is for</span>
		<input
			type="text"
			autocomplete="off"
			class="world-input"
			placeholder="Keep food affordable in the city through the lean season"
			value={plan.profile.objective}
			oninput={(event) => setObjective(event.currentTarget.value)}
		/>
	</label>

	<fieldset>
		<legend class="mb-2 text-sm font-medium">Who is planning</legend>
		<div class="flex flex-wrap gap-2">
			{#each content.actors as actor (actor.id)}
				<button
					type="button"
					class="world-chip"
					data-actor={actor.id}
					title={actor.description}
					aria-pressed={plan.profile.actor === actor.id}
					onclick={() => setActor(actor.id)}
				>
					{actor.label}
				</button>
			{/each}
		</div>
	</fieldset>

	<fieldset>
		<legend class="mb-2 text-sm font-medium">Topics</legend>
		<div class="flex flex-wrap gap-2">
			{#each content.topics as topic (topic.id)}
				<button
					type="button"
					class="world-chip"
					data-topic={topic.id}
					aria-pressed={plan.profile.topics.includes(topic.id)}
					onclick={() => onchange(toggleTopic(plan, topic.id))}
				>
					{topic.label}
				</button>
			{/each}
		</div>
	</fieldset>
</div>
