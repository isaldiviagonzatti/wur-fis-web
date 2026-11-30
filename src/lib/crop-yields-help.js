/**
 * Short explanations of the crop-yields page's terms, for its hover explainers.
 *
 * Only terms a non-specialist cannot read off the screen get one.
 */
export const CONTROL_HELP = {
	variable:
		'Reported values come from official statistics: HarvestStat for regions, provinces and counties, FAOSTAT for countries.',
	showBy:
		'Admin 1 areas (regions, provinces or counties) or whole countries. Grid cells (about 11 km) exist only for the model, since statistics are reported per area.',
	year: 'The year whose values colour the map and are reported for the selected place. Agreement is one number for the whole period, so with agreement shown the year only moves the mark in the place\'s charts.',
	opacity: 'Fade the data layer to see borders and place names underneath.'
};

export const LEGEND_HELP = {
	anomaly:
		'How far a year was from the trend of that place, as a share of the trend: −20% is a year a fifth below normal. Model and statistics are each measured against their own trend, so they share this scale, and a model that swings too much or too little shows it.',
	agreement:
		'Correlation between the model\'s and the statistics\' anomalies over the years both have, with at least 10 years needed. A value of 1 means they rise and fall together every year, 0 that the model says nothing about which years were good or bad, negative that they tend to disagree.',
	skill:
		'R² compares the model\'s anomalies with the statistics\' year by year, size included. 1 is a perfect match, 0 no better than assuming an average year every year, below 0 worse than that. Unlike the correlation, it drops when the model\'s swings are too large or too small.',
	reported:
		'Colour classes are set from every year of the shown areas, so a colour means the same amount whichever year is selected. Hatched areas report this crop, but not in the selected year.'
};

export const SECTION_HELP = {
	reported:
		'Values as reported in the statistics, and the model\'s yield. Dashed lines are the trends removed before comparing years: a straight line or a gentle curve, whichever fits best, or the average when there is no clear trend. The model is not calibrated, so its yields are scaled to the FAOSTAT national average for the crop: their level matches FAOSTAT by construction and says nothing about the model, while their swings and trend are the model\'s own.',
	anomalies:
		'Each series\' distance from its own trend, as a share of that trend. Where the lines move together, the model captures what made that year good or bad; where the model\'s swings are larger or smaller, it over- or underreacts to that year\'s weather.',
	cropMix:
		'Harvested area of the main crops here. Model land use is the SPAM 2017 map the model is run with, the same in every year; reported area is the average of the last five reported years.',
	cell: 'A grid cell has no statistics of its own, so its model anomalies are drawn against the reported anomalies of the province it lies in.'
};
