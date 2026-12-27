/**
 * Navigation data: every page's title and description, which the page shows
 * at its top (`PageIntro`), and its short subtitle, which the home page shows
 * under the title on a card. The header and footer link to the same pages. There are no section overview pages: each page introduces
 * itself.
 */
/** The site's name, for labels and titles; the header shows it as the logo (assets/logo.svg). */
export const SITE_NAME = 'Foodshed Information Service';
/** The home page's headline, split for its typographic hierarchy. */
export const SITE_SLOGAN_PARTS = ['Connecting', 'data', 'for', 'resilient', 'food systems'];
export const SITE_SLOGAN = SITE_SLOGAN_PARTS.join(' ');

export const PAGES = {
	yieldForecast: {
		href: '/yield-forecast',
		title: 'Yield Forecast',
		subtitle: 'Seasonal crop yield outlooks',
		description:
			"Forecasts, updated monthly, of how this season's crop yields compare with normal, including how the season has gone so far and the range of possible yields at harvest."
	},
	planner: {
		href: '/foodshed/planner',
		title: 'Foodshed Planner',
		menuTitle: 'Planner',
		subtitle: 'Design a food-system analysis',
		// Until it is ready: a home card without a link, off the header menu and footer;
		// /foodshed/planner still opens it.
		comingSoon: true,
		unlisted: true,
		description:
			'Set out what your plan should achieve, then choose the parts of the food system to study and the methods, indicators and data to study them with.'
	},
	cropStatistics: {
		href: '/data-explorer/crop-statistics',
		title: 'Crop Statistics',
		subtitle: 'Reported yield, production and harvested area',
		description:
			'See reported yield, production, and harvested area by country and region. Also includes information about how our crop model performs against reported statistics.'
	},
	atlas: {
		href: '/foodshed/atlas',
		title: 'Foodshed Atlas',
		menuTitle: 'Atlas',
		subtitle: 'Where food comes from, today and in the future',
		comingSoon: true,
		description:
			'Analysis showing how production, distribution and trade, and food demand combine to shape foodsheds today and under long-term scenarios.'
	},
	cropCalendars: {
		href: '/data-explorer/crop-calendars',
		title: 'Crop Calendars',
		subtitle: 'When major crops are sown and harvested',
		description:
			'Sowing and harvest timing for major crops by agro-ecological zone.'
	},
	environment: {
		href: '/data-explorer/environment',
		title: 'Environment',
		subtitle: 'Topography, water, soils and land cover',
		comingSoon: true,
		description:
			'Spatial environmental layers used in our analysis, including topography, hydrology, soils, and land cover and use.'
	},
	climate: {
		href: '/data-explorer/climate',
		title: 'Climate',
		subtitle: 'Long-term averages, variability and future scenarios',
		comingSoon: true,
		description:
			'Climatology layers covering long-term averages and variability of temperature, precipitation, radiation, and wind, as well as climate change scenarios.'
	}
};

const live = (items) => items.filter((item) => !item.comingSoon);

/** The home cards, in the order of PAGES, those that can be opened first. */
export const HOME_NAV_ITEMS = [
	...live(Object.values(PAGES)),
	...Object.values(PAGES).filter((item) => item.comingSoon)
];
export const FOODSHED_NAV_ITEMS = [PAGES.planner, PAGES.atlas];
export const DATA_EXPLORER_NAV_ITEMS = [
	PAGES.cropStatistics,
	PAGES.cropCalendars,
	PAGES.environment,
	PAGES.climate
];

/**
 * Top-level sections of the site header. A section with `items` opens a short
 * dropdown of its pages, each named by its `menuTitle` if it has one (the
 * section name already says "Foodshed"); its `href` is only the URL prefix that
 * marks it active.
 */
const listed = (items) => items.filter((item) => !item.unlisted);

export const SITE_NAV = [
	{ href: PAGES.yieldForecast.href, title: 'Yield Forecast' },
	{ href: '/foodshed', title: 'Foodshed', items: listed(FOODSHED_NAV_ITEMS) },
	{ href: '/data-explorer', title: 'Data Explorer', items: listed(DATA_EXPLORER_NAV_ITEMS) },
	{ href: '/about-us', title: 'About' }
];

export const SOURCE_CODE_URL = 'https://git.wur.nl/phd-isaldiviagonzatti/fis-web';

/** Link columns of the site footer: only pages that are live. */
export const FOOTER_COLUMNS = [
	{ title: 'Tools', links: live([PAGES.yieldForecast, ...FOODSHED_NAV_ITEMS]) },
	{ title: 'Data', links: live(DATA_EXPLORER_NAV_ITEMS) },
	{
		title: 'About',
		// The footer adds a "Send feedback" button to this column when feedback is set up.
		feedback: true,
		links: [
			{ href: '/', title: 'Home' },
			{ href: '/about-us', title: 'About us' },
			{ href: SOURCE_CODE_URL, title: 'Source code', external: true }
		]
	}
];
