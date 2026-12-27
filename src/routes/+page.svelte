<!--
  Home page — the slogan and a card for each of its pages (there are no
  section overview pages). The SAFE4ALL context is in the footer.
-->
<script>
	import NavigationCardGrid from '$lib/components/NavigationCardGrid.svelte';
	import FoodshedContour from '$lib/components/FoodshedContour.svelte';
	import { HOME_NAV_ITEMS, SITE_SLOGAN, SITE_SLOGAN_PARTS } from '$lib/navigation.js';
	const [lead, data, forWord, resilient, foodSystems] = SITE_SLOGAN_PARTS;
</script>

<header class="home-hero px-page">
	<FoodshedContour />
	<div class="hero-slogan-wrap">
		<h1 class="hero-slogan" aria-label={SITE_SLOGAN}>
			<span class="hero-lead">
				{lead} <span class="hero-data">{data}</span> {forWord}
			</span>
			<span class="hero-big">{resilient}</span>
			<span class="hero-mid">{foodSystems}</span>
		</h1>
	</div>
</header>

<div class="px-page pb-12">
	<!-- Cards -->
	<NavigationCardGrid items={HOME_NAV_ITEMS} />
</div>

<style>
	.home-hero {
		position: relative;
		isolation: isolate;
		display: grid;
		align-content: center;
		min-height: clamp(13.5rem, 39vw, 36.875rem);
		padding-block: 2rem;
		overflow: clip;
	}

	/* On light mode's mid slate the headline is dark, like the header, and its
	   light words are Ice: Mist is too faint there. */
	:global(html:not(.dark)) .home-hero {
		--foreground: var(--brand);
		--muted-foreground: var(--brand-foreground);
	}

	.hero-slogan-wrap {
		position: relative;
		z-index: 1;
		width: 100%;
		container-type: inline-size;
	}

	.hero-slogan {
		width: 100em;
		margin: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 2.5em;
		font-size: min(1cqw, 7.6px);
		font-weight: 800;
		text-transform: uppercase;
		white-space: nowrap;
		color: var(--foreground);
	}

	.hero-lead, .hero-big, .hero-mid { line-height: .74; }

	.hero-lead {
		font-size: 8.22em;
		font-weight: 300;
		letter-spacing: .02em;
		margin-inline-start: -.064em;
		color: var(--muted-foreground);
	}

	.hero-data { font-weight: 500; color: var(--foreground); }

	.hero-big, .hero-mid {
		letter-spacing: -.035em;
		margin-inline-start: -.057em;
	}

	.hero-big { font-size: 21.016em; }
	.hero-mid { font-size: 13.23em; }
</style>
