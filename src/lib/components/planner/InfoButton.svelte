<!--
  InfoButton — the round "i" that opens the detail sheet about something.
-->
<script>
	import Info from '@lucide/svelte/icons/info';

	let { label, onclick, class: className = '' } = $props();
</script>

<button
	type="button"
	aria-label="About {label}"
	{onclick}
	class={[
		'grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-foreground/75 outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
		className
	]}
>
	<Info size={20} strokeWidth={1.5} aria-hidden="true" />
</button>
