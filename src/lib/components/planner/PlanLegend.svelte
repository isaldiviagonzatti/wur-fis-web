<!--
  PlanLegend — the legend of the finished plan: only the chosen cards, each
  with the parts it measures, the examples picked and the note. Below it the
  downloads, which the picture itself leaves out.
-->
<script>
	import Download from '@lucide/svelte/icons/download';
	import ImageDown from '@lucide/svelte/icons/image-down';
	import Table from '@lucide/svelte/icons/table';
	import { ELEMENT_ICONS, KIND_ICONS } from '$lib/planner/element-icons.js';
	import { planSections } from '$lib/planner/guide-steps.js';

	let { content, plan, linked, drawing, onpick, onhot, onpng, oncsv, onfile } = $props();

	const sections = $derived(
		planSections(content, plan).filter((section) => section.kind && section.count)
	);
</script>

<div data-legend>
	{#if sections.length}
		<div class="grid gap-x-8 gap-y-6 @4xl:grid-cols-3">
			{#each sections as section (section.id)}
				{@const Kind = KIND_ICONS[section.kind]}
				<section aria-labelledby="legend-{section.id}" class="min-w-0">
					<h3 id="legend-{section.id}" class="mb-2 flex items-center gap-2 text-base font-medium">
						<Kind size={18} strokeWidth={1.5} aria-hidden="true" />{section.label}
					</h3>
					<ul class="space-y-3">
						{#each section.cards as { card, ref, items, note, targets } (ref)}
							<li
								data-row={ref}
								onpointerenter={() => onhot(targets)}
								onpointerleave={() => onhot(null)}
								onfocusin={() => onhot(targets)}
								onfocusout={() => onhot(null)}
							>
								<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
									<button
										type="button"
										class="world-chip"
										data-chip={ref}
										data-chosen
										data-linked={linked.has(ref) ? '' : undefined}
										aria-haspopup="dialog"
										onclick={() => onpick(ref)}
									>
										{card.label}
									</button>
									{#if targets.length}
										<ul class="flex flex-wrap gap-2" aria-label="Measures">
											{#each targets as id (id)}
												{@const Icon = ELEMENT_ICONS[id]}
												<li title={content.elementLabels[id]}>
													<Icon size={18} strokeWidth={1.5} aria-hidden="true" />
													<span class="sr-only">{content.elementLabels[id]}</span>
												</li>
											{/each}
										</ul>
									{/if}
								</div>
								{#if items.length}
									<p class="mt-1 text-sm wrap-break-word">{items.join(', ')}</p>
								{/if}
								{#if note}
									<p class="world-muted mt-1 text-sm wrap-break-word whitespace-pre-line">{note}</p>
								{/if}
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		</div>
	{:else}
		<p class="world-muted text-[15px]">No indicators, methods or data chosen yet.</p>
	{/if}

	<div class="mt-6 flex flex-wrap gap-3" data-export="no">
		<button type="button" class="world-button" disabled={drawing} onclick={onpng}>
			<ImageDown size={16} aria-hidden="true" />Download picture (PNG)
		</button>
		<button type="button" class="world-button" onclick={oncsv}>
			<Table size={16} aria-hidden="true" />Download table (CSV)
		</button>
		<button type="button" class="world-button" onclick={onfile}>
			<Download size={16} aria-hidden="true" />Save plan file
		</button>
	</div>
</div>
