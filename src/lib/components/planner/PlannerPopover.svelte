<!--
  PlannerPopover — the one popover of the planner, anchored to whatever was
  clicked. Not modal: clicking or tabbing elsewhere closes it. `onclose` gets
  true when focus should go back to the anchor (Escape).
-->
<script>
	import { Popover } from 'bits-ui';

	// Keeps a tall popover clear of the site header.
	const PADDING = { top: 68, right: 12, bottom: 12, left: 12 };

	let {
		anchor,
		label,
		side = 'top',
		align = 'center',
		focusFirst = false,
		hidden,
		onclose,
		children
	} = $props();

	let ref = $state(null);
	// Set when the user has moved on, so that focus is left where it went.
	let left = false;

	function openFocus(event) {
		if (focusFirst) return;
		event.preventDefault();
		ref?.focus({ preventScroll: true });
	}
</script>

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
			collisionPadding={PADDING}
			trapFocus={false}
			role="dialog"
			aria-label={label}
			class="planner world-pop"
			data-hidden={hidden ? '' : undefined}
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
