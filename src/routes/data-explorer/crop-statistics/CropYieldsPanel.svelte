<!--
  CropYieldsPanel — what the map says about the selected place, beside or below
  the map. Laid out by the width of its container (MapToolLayout), not the screen.

  For an area: one chart switching between the values (reported, and the model's
  yield scaled to the FAOSTAT level, with their trends) and the anomalies of
  model and statistics as a share of their own trends, plus the crop mix. For a
  grid cell, which has no statistics of its own: the cell's model anomalies
  against the reported anomalies of its province, and the model's crop mix in
  the cell.
-->
<script>
	import CropMixBars from '$lib/components/CropMixBars.svelte';
	import InfoTip from '$lib/components/InfoTip.svelte';
	import PlaceCard from '$lib/components/PlaceCard.svelte';
	import PlaceCardSection from '$lib/components/PlaceCardSection.svelte';
	import YearSeriesChart from '$lib/components/YearSeriesChart.svelte';
	import {
		MIN_COUNTRY_COVERAGE,
		SOURCE_LABELS,
		VARIABLES,
		correlation,
		describeOverlap,
		formatCompact,
		formatPercent,
		formatSkill,
		formatVariableValue,
		reportedSource,
		seriesColors
	} from '$lib/crop-yields.js';
	import { LEGEND_HELP, SECTION_HELP } from '$lib/crop-yields-help.js';
	import { theme } from '$lib/theme.svelte.js';

	let {
		title,
		level,
		variable,
		years,
		yearIndex,
		cropId,
		faoItems = [],
		// The selected area, or null when a cell is selected.
		zone = null,
		// The selected cell: { areaHa, anomaly: number[] } and its province's zone.
		cell = null,
		province = null,
		// Promise of the crop mix rows.
		cropMixRequest = null,
		notes = [],
		clearLabel,
		onClear,
		// Crop ids the page can switch to, and how; clicking a crop in the mix calls it.
		selectableCrops = [],
		onSelectCrop = null,
		// Measured heights, so the page can end its map where the year charts end
		// (body: everything under the header).
		headerHeight = $bindable(0),
		metricsHeight = $bindable(0),
		chartsHeight = $bindable(0),
		bodyHeight = $bindable(0)
	} = $props();

	const colors = $derived(seriesColors(theme.dark));
	const markYear = $derived(yearIndex >= 0 ? years[yearIndex] : null);
	const REPORTED_ORDER = ['harveststat', 'fao'];
	const HAIRLINE = 'divide-y divide-brand-muted/50';

	// The anomaly variables have no reported quantity of their own; show yield.
	const field = $derived(VARIABLES[variable].kind === 'reported' ? VARIABLES[variable].field : 'yield');
	const fieldLabel = $derived({ yield: 'yield', area: 'harvested area', production: 'production' }[field]);
	const fieldUnit = $derived(VARIABLES[field].unit);

	// Which view the chart shows; a cell has no values of its own, only anomalies.
	let view = $state('values');
	const showModelValues = $derived(field === 'yield' && Boolean(zone?.series.model));

	const valueSeries = $derived.by(() => {
		if (!zone) return [];
		const sources = REPORTED_ORDER.filter((source) => zone.series[source]);
		if (showModelValues) sources.push('model');
		return sources.flatMap((source) => {
			const block = zone.series[source];
			const label = source === 'model' ? `${SOURCE_LABELS.model} (scaled)` : SOURCE_LABELS[source];
			const line = { key: source, label, color: colors[source], values: block[field] };
			if (field !== 'yield') return [line];
			return [
				line,
				{ key: `${source}-trend`, label: `${label} trend`, color: colors[source], values: block.trend, dashed: true }
			];
		});
	});
	const hasValues = $derived(!cell && valueSeries.length > 0);
	const activeView = $derived(hasValues ? view : 'anomalies');
	const viewOptions = $derived([
		{ value: 'values', label: `${field === 'yield' ? 'Yield' : fieldLabel[0].toUpperCase() + fieldLabel.slice(1)} (${fieldUnit})` },
		{ value: 'anomalies', label: 'Yield anomaly (%)' }
	]);


	const anomalySeries = $derived.by(() => {
		if (cell) {
			const series = [
				{ key: 'model', label: 'Model, this cell', color: colors.model, values: cell.anomaly }
			];
			if (province?.series.harveststat) {
				series.push({
					key: 'harveststat',
					label: `HarvestStat, ${province.zone_name}`,
					color: colors.harveststat,
					values: province.series.harveststat.anomaly
				});
			}
			return series;
		}
		if (!zone) return [];
		return ['model', ...REPORTED_ORDER]
			.filter((source) => zone.series[source])
			.map((source) => ({
				key: source,
				label: SOURCE_LABELS[source],
				color: colors[source],
				values: zone.series[source].anomaly
			}));
	});

	const metrics = $derived.by(() => {
		if (cell) {
			const match = province?.series.harveststat
				? correlation(cell.anomaly, province.series.harveststat.anomaly)
				: null;
			return [
				{ label: 'Model crop area in cell', value: `${formatCompact(cell.areaHa)} ha` },
				{
					label: 'Agreement with province statistics',
					help: LEGEND_HELP.agreement,
					value: match ? `r = ${match.r.toFixed(2)}` : '—',
					detail: match ? describeOverlap(match.n) : 'not enough overlapping years'
				}
			];
		}
		if (!zone) return [];
		const source = reportedSource(level, zone);
		const reported = zone.series[source]?.[field]?.[yearIndex];
		const items = [
			{
				label: `Reported ${fieldLabel} in ${markYear}`,
				value: Number.isFinite(reported) ? `${field === 'yield' ? reported.toFixed(2) : formatCompact(reported)} ${fieldUnit}` : '—',
				detail: Number.isFinite(reported) ? SOURCE_LABELS[source] : 'not reported this year'
			}
		];
		for (const [comparison, label] of [
			['model_vs_harveststat', 'Model vs HarvestStat'],
			['model_vs_fao', 'Model vs FAOSTAT'],
			['fao_vs_harveststat', 'FAOSTAT vs HarvestStat']
		]) {
			const entry = zone.agreement?.[comparison];
			if (entry) {
				const hasSkill = Number.isFinite(entry.r2);
				items.push({
					label,
					help: hasSkill ? `${LEGEND_HELP.agreement} ${LEGEND_HELP.skill}` : LEGEND_HELP.agreement,
					value: hasSkill
						? `${formatVariableValue('agreement', entry.r)}, R² = ${formatSkill(entry.r2)}`
						: formatVariableValue('agreement', entry.r),
					detail: describeOverlap(entry.n)
				});
			}
		}
		if (items.length === 1 && zone.series.model) {
			items.push({ label: 'Agreement', help: LEGEND_HELP.agreement, value: '—', detail: 'fewer than 10 overlapping years' });
		}
		return items;
	});

	const formatReported = $derived(field === 'yield' ? (value) => value.toFixed(1) : formatCompact);
	const reportedColor = $derived(colors[level === 'country' ? 'fao' : 'harveststat']);
	const reportedLabel = $derived(`Reported (${level === 'country' ? 'FAOSTAT' : 'HarvestStat'})`);
</script>

<PlaceCard {title} {clearLabel} {onClear} bind:headerHeight>
	<div class={HAIRLINE} bind:offsetHeight={bodyHeight}>
		<div class="flex flex-wrap justify-center gap-x-12 gap-y-3 p-4" bind:offsetHeight={metricsHeight}>
			{#each metrics as metric (metric.label)}
				<div class="flex flex-col items-center gap-0.5 text-center">
					{#if metric.help}
						<InfoTip text={metric.help} class="text-[13px] text-muted-foreground">{metric.label}</InfoTip>
					{:else}
						<span class="text-[13px] text-muted-foreground">{metric.label}</span>
					{/if}
					<p class="text-base font-semibold text-foreground">{metric.value}</p>
					{#if metric.detail}
						<p class="text-xs text-muted-foreground">{metric.detail}</p>
					{/if}
				</div>
			{/each}
		</div>

		<div
			class="grid {HAIRLINE} @4xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] @4xl:divide-x @4xl:divide-y-0"
		>
			<!-- The outer box stretches to the row; the inner one is measured. -->
			<div>
				<div class={HAIRLINE} bind:offsetHeight={chartsHeight}>
					{#if hasValues || anomalySeries.length}
						<PlaceCardSection
							title={activeView === 'values' ? (field === 'yield' ? 'Yield' : `Reported ${fieldLabel}`) : 'Yield anomalies'}
							help={activeView === 'values'
								? SECTION_HELP.reported
								: cell
									? `${SECTION_HELP.anomalies} ${SECTION_HELP.cell}`
									: SECTION_HELP.anomalies}
							note={activeView === 'values' ? `(${fieldUnit})` : '(% from trend)'}
						>
							{#if hasValues}
								<div class="mx-auto mb-3 grid w-fit grid-cols-2 gap-1 rounded-md bg-muted/75 p-0.5">
									{#each viewOptions as option (option.value)}
										<button
											type="button"
											aria-pressed={activeView === option.value}
											onclick={() => (view = option.value)}
											class={[
												'cursor-pointer rounded-[calc(var(--radius)-4px)] px-3 py-1 text-xs font-medium transition-colors',
												activeView === option.value
													? 'bg-foreground text-background shadow-xs'
													: 'text-muted-foreground hover:bg-background/70 hover:text-foreground'
											]}
										>
											{option.label}
										</button>
									{/each}
								</div>
							{/if}
							{#if activeView === 'values'}
								<YearSeriesChart {years} series={valueSeries} formatValue={formatReported} {markYear} />
								{#if level === 'country' && zone.series.harveststat}
									<p class="mt-2 text-xs text-muted-foreground">
										HarvestStat country totals are shown only for years in which the reporting regions
										hold at least {Math.round(100 * MIN_COUNTRY_COVERAGE)}% of the crop's area.
									</p>
								{/if}
							{:else}
								<YearSeriesChart
									{years}
									series={anomalySeries}
									formatValue={formatPercent}
									zeroLine
									{markYear}
								/>
							{/if}
						</PlaceCardSection>
					{/if}
				</div>
			</div>

			<PlaceCardSection title="Crops grown here" help={SECTION_HELP.cropMix}>
				{#await cropMixRequest}
					<p class="text-sm text-muted-foreground">Loading crops…</p>
				{:then items}
					{#if items?.length}
						<CropMixBars
							{items}
							selectedCrop={cropId}
							modelColor={colors.model}
							reportedColor={cell ? undefined : reportedColor}
							reportedLabel={cell ? '' : reportedLabel}
							selectable={selectableCrops}
							{onSelectCrop}
						/>
					{:else}
						<p class="text-sm text-muted-foreground">No crop areas for this place.</p>
					{/if}
				{:catch error}
					<p class="text-sm text-destructive">Could not load the crops. {error.message}</p>
				{/await}
				{#if faoItems.length > 1}
					<p class="mt-3 text-xs text-muted-foreground">
						In the statistics, this crop group adds up: {faoItems.join('; ')}.
					</p>
				{/if}
				{#each notes as note (note)}
					<p class="mt-2 text-xs text-muted-foreground">{note}</p>
				{/each}
			</PlaceCardSection>
		</div>
	</div>
</PlaceCard>
