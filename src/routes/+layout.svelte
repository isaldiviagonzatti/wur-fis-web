<!--
  App shell: the brand header on top, then the page, which scrolls with the
  footer below it. Holds the feedback dialog, opened by the floating button in
  the bottom-right corner and by the footer, and the tooltip provider that
  InfoTip needs.
-->
<script>
	import favicon from '$lib/assets/favicon.svg';
	import '@fontsource-variable/inter';
	// Fetched only by pages that set italic text (the home page's slogan).
	import '@fontsource-variable/inter/wght-italic.css';
	import '../app.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { PAGES } from '$lib/navigation.js';
	import { afterNavigate } from '$app/navigation';
	import { Tooltip } from 'bits-ui';
	import FeedbackButton from '$lib/components/FeedbackButton.svelte';
	import FeedbackDialog from '$lib/components/FeedbackDialog.svelte';
	import SiteFooter from '$lib/components/SiteFooter.svelte';
	import SiteHeader from '$lib/components/SiteHeader.svelte';
	import { isFeedbackAvailable } from '$lib/feedback.js';
	import { theme } from '$lib/theme.svelte.js';

	let { children } = $props();

	const planner = $derived(page.route.id === PAGES.planner.href);
	const home = $derived(page.route.id === '/');
	let feedbackOpen = $state(false);
	const openFeedback = isFeedbackAvailable() ? () => (feedbackOpen = true) : null;

	afterNavigate(({ type }) => {
		// count.js only counts the initial page load; client-side navigations are counted here.
		if (type !== 'enter') window.goatcounter?.count?.();
	});

	onMount(() => {
		document.documentElement.classList.toggle('dark', theme.dark);
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<Tooltip.Provider delayDuration={300}>
	<div class="app-shell flex flex-col overflow-hidden bg-background text-foreground">
		<SiteHeader showThemeSwitch={!planner} />
		<main class={["flex-1 overflow-auto", planner && "planner-scroll", home && "dark home-page"]}>
			<div class="flex min-h-full flex-col">
				<div class="flex-1">
					{@render children()}
				</div>
				<SiteFooter onfeedback={openFeedback} />
			</div>
		</main>
	</div>
	{#if openFeedback}<FeedbackButton onclick={openFeedback} />{/if}
	<FeedbackDialog bind:open={feedbackOpen} />
</Tooltip.Provider>

<style>
	/* The home page always uses the dark theme's colours. In light mode its page is
	   a mid slate instead of black, on which the header, the headline, the cards and
	   the footer are the band's dark slate. The 5% Mist gives the headline 3.1:1. */
	.home-page {
		background-color: var(--background);
		color: var(--foreground);
	}

	:global(html:not(.dark)) .home-page {
		--background: color-mix(in srgb, var(--brand-muted) 5%, var(--brand-accent));
		--surface-tint: var(--brand);
		--scrollbar-thumb: color-mix(in oklab, var(--brand-foreground) 45%, transparent);
		--scrollbar-thumb-hover: color-mix(in oklab, var(--brand-foreground) 65%, transparent);
	}

	/* The page scrollbar sits on the shell background behind the planner. */
	.planner-scroll {
		color-scheme: light;
		background-color: white;
		--scrollbar-thumb: color-mix(in oklab, var(--text-muted-light) 35%, transparent);
		--scrollbar-thumb-hover: color-mix(in oklab, var(--text-muted-light) 50%, transparent);
	}
</style>
