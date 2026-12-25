<!--
  ChoiceTile — one option of a planner step: a full-width toggle with the name
  and one line under it, and beside it a separate button for more about it.
  With `add`, it offers to add the option instead of showing a chosen state.
  `onpoint` reports the pointer or keyboard focus resting on the tile.
-->
<script>
	import Check from '@lucide/svelte/icons/check';
	import Plus from '@lucide/svelte/icons/plus';
	import InfoButton from './InfoButton.svelte';

	let {
		label,
		detail = '',
		icon: Icon = null,
		selected = false,
		highlighted = false,
		add = false,
		onclick,
		oninfo,
		onpoint = () => {}
	} = $props();
</script>

<div
	role="group"
	aria-label={label}
	data-tile
	class={[
		'flex items-stretch rounded-md border-l-[3px] transition-colors',
		selected
			? 'border-(--planner-accent) bg-surface-tint-strong'
			: 'border-transparent bg-surface-tint hover:bg-surface-tint-strong/60',
		highlighted && 'ring-2 ring-brand-accent'
	]}
	onpointerenter={() => onpoint(true)}
	onpointerleave={() => onpoint(false)}
	onfocusin={() => onpoint(true)}
	onfocusout={() => onpoint(false)}
>
	<button
		type="button"
		aria-pressed={add ? undefined : selected}
		{onclick}
		class="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md py-3 pr-1 pl-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
	>
		{#if Icon}<Icon size={24} strokeWidth={1.5} class="shrink-0" aria-hidden="true" />{/if}
		<span class="min-w-0 flex-1">
			<span class="block text-base leading-snug font-medium">{label}</span>
			{#if detail}
				<span
					class={[
						'mt-0.5 block text-sm leading-snug',
						selected ? 'text-foreground' : 'text-muted-foreground'
					]}
				>
					{detail}
				</span>
			{/if}
		</span>
		{#if add}
			<span class="flex shrink-0 items-center gap-1 text-sm font-medium">
				<Plus size={18} aria-hidden="true" />Add
			</span>
		{:else}
			<Check size={20} class={['shrink-0', !selected && 'invisible']} aria-hidden="true" />
		{/if}
	</button>
	<InfoButton {label} onclick={oninfo} class="mx-1 self-center" />
</div>
