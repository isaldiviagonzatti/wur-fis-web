/**
 * Short explanations of the crop-yields page's terms, for its hover explainers.
 *
 * Only terms a non-specialist cannot read off the screen get one. Keep each to
 * what the reader needs to read the screen; method details belong in the
 * Methodology tab.
 */
export const CONTROL_HELP = {
	variable: 'Reported figures come from HarvestStat for regions and FAOSTAT for countries.',
	showBy: 'Regions or whole countries. Grid cells (about 11 km) show the model only.',
	year: 'The year shown on the map and marked in the charts. Agreement covers all years.',
	opacity: 'Fade the layer to see borders and place names underneath.'
};

export const LEGEND_HELP = {
	anomaly: 'How much better or worse a year was than usual for that place: −20% is a fifth below its trend.',
	agreement:
		'How well the model picks out good and bad years: 1 is a perfect match, 0 no relation, negative opposite. Needs at least 10 years.',
	skill:
		'R² also checks the size of the swings: 1 is a perfect match, below 0 worse than assuming an average year.',
	reported: 'Colours mean the same amount in every year. Hatched areas report this crop, but not this year.'
};

export const SECTION_HELP = {
	reported: 'Yields from the statistics and the model. Dashed lines are the long-term trends.',
	anomalies:
		'Each series above or below its own trend. Where the lines move together, the model captures what made the year good or bad.',
	cropMix:
		'Harvested area of the main crops. The model uses a fixed crop map (SPAM 2017); reported area is the average of the last five years.',
	cell: 'Grid cells have no statistics, so the model is compared with the province around them.'
};
