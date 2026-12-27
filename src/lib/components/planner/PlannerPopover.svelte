<!-- Centered reading cards and an anchored editor for the plan goal. -->
<script>
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import X from '@lucide/svelte/icons/x';
	import { Dialog, Popover } from 'bits-ui';

	const CARD_LABELS = { indicator: 'Indicator', method: 'Method', data: 'Data' };

	let {
		anchor,
		label,
		side = 'top',
		align = 'center',
		focusFirst = false,
		centered = false,
		flip = false,
		cardKind = null,
		backLabel = null,
		onback = null,
		onclose,
		children
	} = $props();
	// The main scroller starts below the responsive site header.
	const collisionPadding = $derived({
		top: (anchor?.closest('main')?.getBoundingClientRect().top ?? 0) + 8,
		right: 12,
		bottom: 12,
		left: 12
	});

	let ref = $state(null);
	// Set when the user has moved on, so that focus is left where it went.
	let left = false;

	function openFocus(event) {
		if (focusFirst) return;
		event.preventDefault();
		ref?.focus({ preventScroll: true });
	}
</script>

{#if centered}
	<Dialog.Root open={true} onOpenChange={(open) => { if (!open) onclose(true); }}>
		<Dialog.Portal>
			<Dialog.Overlay class="world-card-overlay" />
			<Dialog.Content
				bind:ref
				aria-label={label}
				aria-describedby={undefined}
				class="planner world-pop world-centered"
				data-card-kind={cardKind}
				data-flip={flip ? '' : undefined}
				onOpenAutoFocus={openFocus}
				onCloseAutoFocus={(event) => event.preventDefault()}
			>
				<Dialog.Title class="sr-only" aria-hidden="true">{label}</Dialog.Title>
				<div class="world-card-face">
					<Dialog.Close class="world-icon-button card-close" aria-label="Close details"><X size={18} /></Dialog.Close>
					{#if onback}
						<button type="button" class="world-link world-muted mb-2 flex items-center gap-1 pr-9 text-left" aria-label="Back to {backLabel}" onclick={onback}>
							<ChevronLeft size={16} class="shrink-0" aria-hidden="true" />{backLabel}
						</button>
					{/if}
					{#if cardKind}<p class="card-kind world-muted">{CARD_LABELS[cardKind]}</p>{/if}
					{@render children()}
				</div>
			</Dialog.Content>
		</Dialog.Portal>
	</Dialog.Root>
{:else}
	<Popover.Root
		open={true}
		onOpenChange={(open) => {
			if (!open) onclose(!left);
		}}
	>
		<Popover.Portal>
			<Popover.Content
				bind:ref
				customAnchor={anchor}
				{side}
				{align}
				sideOffset={8}
				{collisionPadding}
				trapFocus={false}
				role="dialog"
				aria-label={label}
				class="planner world-pop"
				onOpenAutoFocus={openFocus}
				onCloseAutoFocus={(event) => event.preventDefault()}
				onInteractOutside={() => (left = true)}
				onFocusOutside={() => {
					left = true;
					onclose(false);
				}}
			>
				{@render children()}
			</Popover.Content>
		</Popover.Portal>
	</Popover.Root>
{/if}
