<!--
  NavigationCardGrid — reusable linked card grid for route landing pages, each
  card a page's title and subtitle.
  An item marked `comingSoon` shows a badge and no link, so an unfinished
  section cannot be opened. On wide screens the pages that can be opened sit
  three to a row and the unfinished ones four, so three and four fill two rows.
-->
<script>
	import { Badge } from '$lib/components/ui/badge';
	import { Card, CardDescription, CardHeader, CardTitle } from '$lib/components/ui/card';

	let { items = [] } = $props();
</script>

<div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-12">
	{#each items as item (item.href)}
		<!-- Set off by a shade, not a frame line. -->
		<Card
			class={[
				'rounded-md border-0 bg-surface-tint',
				item.comingSoon ? 'xl:col-span-3' : 'xl:col-span-4'
			]}
		>
			<CardHeader class="gap-2.5" style="padding: 1.5rem;">
				<CardTitle class="site-title text-2xl leading-tight">
					{#if item.comingSoon}
						{item.title}
					{:else}
						<a
							href={item.href}
							class="underline decoration-2 underline-offset-[6px] hover:text-muted-foreground"
						>
							{item.title}
						</a>
					{/if}
				</CardTitle>
				<CardDescription class="text-lg leading-snug text-balance">{item.subtitle}</CardDescription>
				{#if item.comingSoon}
					<Badge variant="outline" class="mt-1 text-sm">Coming soon</Badge>
				{/if}
			</CardHeader>
		</Card>
	{/each}
</div>
