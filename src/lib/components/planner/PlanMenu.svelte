<!-- File actions for the planner. -->
<script>
	import Download from '@lucide/svelte/icons/download';
	import FolderOpen from '@lucide/svelte/icons/folder-open';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import * as Dialog from '$lib/components/ui/dialog';

	let { storageUnavailable, onopen, onsave, onreset } = $props();

	let fileInput;
	let confirming = $state(false);

	const actions = [
		{ label: 'Open a plan', icon: FolderOpen, run: () => fileInput.click() },
		{ label: 'Save plan file', icon: Download, run: () => onsave() },
		{ label: 'Start over', icon: RotateCcw, run: () => (confirming = true) }
	];

	function open(event) {
		const file = event.currentTarget.files?.[0];
		// Cleared so that choosing the same file again opens it again.
		event.currentTarget.value = '';
		if (file) onopen(file);
	}
</script>

<div class="flex flex-col items-end gap-1">
	<input
		{@attach (node) => { fileInput = node; }}
		type="file"
		accept=".json,application/json"
		class="hidden"
		onchange={open}
	/>
	<div class="flex gap-2">
		{#each actions as action (action.label)}
			<button type="button" class="world-button" aria-label={action.label} title={action.label} onclick={action.run}>
				<action.icon size={16} aria-hidden="true" />
			</button>
		{/each}
	</div>
	{#if storageUnavailable}<p class="world-muted text-xs" role="status">Storage unavailable</p>{/if}
</div>

<Dialog.Root bind:open={confirming}>
	<Dialog.Content showCloseButton={false} class="planner world-dialog gap-4 p-6 sm:max-w-md">
		<Dialog.Title class="text-xl font-medium">Start over?</Dialog.Title>
		<Dialog.Description class="world-muted text-[15px]">
			This clears your plan. Save a plan file first if you want to keep it.
		</Dialog.Description>
		<div class="flex justify-end gap-3">
			<button type="button" class="world-button" onclick={() => (confirming = false)}>
				Cancel
			</button>
			<button
				type="button"
				class="world-button"
				onclick={() => {
					confirming = false;
					onreset();
				}}
			>
				Start over
			</button>
		</div>
	</Dialog.Content>
</Dialog.Root>
