/**
 * Browser smoke test of the Foodshed Planner: picks parts in the picture, links
 * and ticks cards through the popovers, drags an indicator onto a part, checks
 * the plan view, its restore after a reload and every download, and that no
 * visible text of the planner mentions the literature behind its content.
 * Needs a dev server with PUBLIC_DATA_BASE pointing at a local copy of the
 * planner data: `PLANNER_BASE=http://127.0.0.1:5183 node tests/planner-smoke.mjs`.
 */
import { chromium } from 'playwright';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = process.env.PLANNER_BASE ?? 'http://127.0.0.1:5183';
const STORAGE_KEY = 'fis-foodshed-planner:v3';
const FORBIDDEN = /review|papers|studies|literature/i;
const NAME = 'Ghana food plan';
const GOAL = 'Keep enough affordable food in Tamale all year.';
const NOTE = 'Start with maize, "then" rice';
const ACTIVITIES = [
	'production',
	'distribution',
	'processing',
	'retailing_marketing',
	'consumption',
	'waste_management'
];

const content = JSON.parse(
	await readFile(
		new URL('../static/dev-data/foodshed-planner/v3/planner.json', import.meta.url),
		'utf8'
	)
);
const cardById = new Map(content.cards.map((card) => [card.id, card]));
const cardsOfKind = (kind) => content.cards.filter((card) => card.kind === kind).length;

// Names and descriptions that come from the content and contain a word the
// planner itself must not use. They are reported, not counted as failures.
const contentStrings = [
	...content.elements.flatMap((entry) => [entry.short, entry.definition]),
	...content.cards.flatMap((card) => [card.description, ...card.items.map((item) => item.name)])
]
	.filter((text) => text && FORBIDDEN.test(text))
	.sort((a, b) => b.length - a.length);
const contentWarnings = new Set();

let failed = 0;
let passed = 0;
function check(label, ok, detail = '') {
	if (ok) passed++;
	else failed++;
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
}

const downloads = await mkdtemp(path.join(tmpdir(), 'planner-smoke-'));
const browser = await chromium.launch();
const page = await browser.newPage({
	viewport: { width: 1440, height: 900 },
	acceptDownloads: true
});
const errors = [];
page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
page.on('console', (message) => {
	if (message.type() === 'error') {
		errors.push(`console: ${message.text()} ${message.location().url}`);
	}
});

const stage = page.locator('[data-stage]');
const picture = stage.locator('svg[data-map]');
const tray = page.locator('[data-tray]');
const popover = page.locator('.world-pop');
const legend = page.locator('[data-legend]');
const steps = page.getByRole('navigation', { name: 'Steps' });
const title = page.getByLabel('Plan name');
const alert = page.getByRole('alert');

const part = (id) => picture.locator(`[data-part="${id}"]`);
// A part is a group of shapes with gaps between them, so click one of them:
// the disc of a token, or the name tag of a thing.
const clickPart = (id) =>
	part(id)
		.locator(ACTIVITIES.includes(id) ? '.tag .mark' : '.disc')
		.click();
const pressed = async (locator) => (await locator.getAttribute('aria-pressed')) === 'true';
const panel = (id) => page.locator(`[data-open="${id}"]`).click();

async function stored() {
	await page.waitForTimeout(700);
	return page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
}
const storedCard = async (ref) => (await stored()).cards.find((card) => card.ref === ref);

async function escape() {
	await page.keyboard.press('Escape');
	await popover.waitFor({ state: 'detached' });
}

async function wording(where) {
	let text = await page.evaluate(() =>
		[
			document.body.innerText,
			...[...document.querySelectorAll('[data-stage] svg text')].map((node) => node.textContent),
			...[...document.querySelectorAll('[title], [aria-label], [placeholder]')].map((node) =>
				['title', 'aria-label', 'placeholder'].map((name) => node.getAttribute(name)).join(' ')
			)
		].join('\n')
	);
	for (const owned of contentStrings) {
		if (!text.includes(owned)) continue;
		contentWarnings.add(owned);
		text = text.replaceAll(owned, '');
	}
	const match = text.match(FORBIDDEN);
	check(`no literature wording: ${where}`, !match, match?.[0]);
}

async function download(label, root = page) {
	const [file] = await Promise.all([
		page.waitForEvent('download'),
		root.getByRole('button', { name: label }).click()
	]);
	const target = path.join(downloads, file.suggestedFilename());
	await file.saveAs(target);
	return { target, size: (await stat(target)).size };
}

/** Presses on `source`, moves in steps to the middle of `target` and releases. */
async function dragTo(source, target, during = async () => {}) {
	// A chip far down a long list is scrolled to first, as a person would.
	await source.scrollIntoViewIfNeeded();
	const from = await source.boundingBox();
	const to = await target.boundingBox();
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 });
	await during();
	await page.mouse.up();
}

function centerOf(box) {
	return [box.x + box.width / 2, box.y + box.height / 2];
}

/** Pick a short move near the grain, away from the reveal circle. */
function parkingPoint(seed, board, center) {
	const [x, y] = centerOf(seed);
	const distance = ([px, py]) => Math.hypot(px - center[0], py - center[1]);
	return [[x - 24, y], [x + 24, y], [x, y - 24], [x, y + 24]]
		.filter(([px, py]) => px >= board.x + seed.width / 2 && px <= board.x + board.width - seed.width / 2 &&
			py >= board.y + seed.height / 2 && py <= board.y + board.height - seed.height / 2)
		.sort((a, b) => distance(b) - distance(a))[0];
}

// First visit
await page.goto(`${BASE}/foodshed/planner`);
await part('production').waitFor({ timeout: 90000 });
await page.waitForTimeout(500);
const opening = page.locator('[data-reveal]');
check('first visit hides map interactions', await opening.isVisible() && await stage.evaluate(node => node.inert));
check('no step navigation', (await steps.count()) === 0);
const region = await opening.boundingBox();
const threshold = Math.min(245, region.width * .29, region.height * .32);
const boundary = await page.locator('[data-boundary]').boundingBox();
const x = boundary.x + boundary.width / 2, y = boundary.y + boundary.height / 2;
await page.mouse.move(x, y);
await page.waitForTimeout(200);
check('the circle alone cannot start the reveal', !await opening.evaluate(node => node.hasAttribute('data-held')));
const grabSeed = async () => {
	const seed = await page.locator('[data-place]').boundingBox();
	await page.mouse.move(seed.x + seed.width / 2, seed.y + seed.height / 2);
	await page.mouse.down();
};
const initialSeed = await page.locator('[data-place]').boundingBox();
const park = parkingPoint(initialSeed, region, [x, y]);
await grabSeed();
await page.mouse.move(...park, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(400);
check('dropping outside keeps the map hidden', !await opening.evaluate(node => node.hasAttribute('data-held')));
const parked = await page.locator('[data-place]').boundingBox();
check('the grain stays where it was dropped',
	Math.abs(parked.x + parked.width / 2 - park[0]) < 2 &&
	Math.abs(parked.y + parked.height / 2 - park[1]) < 2);
await grabSeed();
await page.mouse.move(x, y, { steps: 15 });
await page.mouse.up();
const bounds = () => stage.evaluate((node, { center, limit }) => {
	const data = node.style.clipPath.split('"')[1];
	const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	outline.setAttribute('d', data);
	const length = outline.getTotalLength();
	const xs = Array.from({ length: 60 }, (_, i) => outline.getPointAtLength(i * length / 60).x);
	const canvas = document.createElement('canvas').getContext('2d');
	const mask = new Path2D(data);
	const radii = Array.from({ length: 72 }, (_, index) => {
		const angle = index * 2 * Math.PI / 72;
		let inner = 0;
		let outer = limit;
		while (outer - inner > .25) {
			const middle = (inner + outer) / 2;
			const inside = canvas.isPointInPath(mask,
				center[0] + middle * Math.cos(angle), center[1] + middle * Math.sin(angle));
			if (inside) inner = middle;
			else outer = middle;
		}
		return inner;
	});
	return { left: Math.min(...xs), right: Math.max(...xs), radii };
}, { center: [x - region.x, y - region.y], limit: Math.hypot(region.width, region.height) });
const greatestRetreat = (before, after) => Math.max(...before.radii.map((radius, index) => radius - after.radii[index]));
await page.waitForFunction(() => document.querySelector('[data-stage]').style.clipPath.startsWith('path('));
const restingEdge = await bounds();
await page.mouse.move(x + 95, y - 25, { steps: 10 });
await page.waitForTimeout(360);
check('after placement, hover partially uncovers the map', await stage.evaluate(node =>
	node.style.clipPath.startsWith('path(') && +node.style.opacity > .05 && +node.style.opacity < 1));
const pushed = await bounds();
check('the edge opens further in the direction of travel', pushed.right - x > x - pushed.left + 30);
await page.mouse.move(x, y, { steps: 8 });
await page.waitForTimeout(500);
const relaxed = await bounds();
check('the edge carries progress forward when the grain comes back', relaxed.right > restingEdge.right + 12);
const returnRetreat = greatestRetreat(pushed, relaxed);
check('no swept part of the edge closes when the grain returns to the centre', returnRetreat <= 1, `${returnRetreat.toFixed(1)} px`);
await page.mouse.move(x - 95, y + 25, { steps: 10 });
await page.waitForTimeout(360);
const opposite = await bounds();
check('the edge follows a new direction independently', opposite.left < relaxed.left - 20, `${Math.round(relaxed.left - opposite.left)} px`);
const oppositeRetreat = greatestRetreat(relaxed, opposite);
check('sweeping in a new direction keeps earlier bulges open', oppositeRetreat <= 1, `${oppositeRetreat.toFixed(1)} px`);
await page.mouse.move(x + 300, y - 80, { steps: 12 });
check('one short sweep leaves room to play', await opening.isVisible());
await page.mouse.move(x - 180, y + 100, { steps: 12 });
await page.waitForTimeout(1050);
check('a return sweep still leaves the grain in play', await opening.isVisible());
const orbit = threshold * .94;
for (let index = 0; index <= 252 && await opening.count(); index++) {
	const angle = index * Math.PI * 2 * 2.1 / 252;
	await page.mouse.move(x + Math.cos(angle) * orbit, y + Math.sin(angle) * orbit);
}
await opening.waitFor({ state: 'detached' });
await page.waitForFunction(() => {
	const stage = document.querySelector('[data-stage]');
	return stage && !stage.inert && !stage.style.clipPath;
});
check('sweeping around the outer edge opens the full map', await stage.evaluate(node =>
	!node.inert && !node.style.clipPath));
const grain = page.locator('.floating-grain');
const start = await grain.boundingBox();
await page.mouse.move(start.x + 28, start.y + 28);
await page.mouse.down();
await page.mouse.move(start.x + 136, start.y - 36, { steps: 7 });
await page.mouse.up();
check('dragging the grain leaves it in place without selecting a part',
	(await grain.boundingBox()).x > start.x + 90 && !(await picture.locator('[aria-pressed=true]').count()));
await picture.locator('.group[data-group=security] .title').hover();
check('food security has its own explanation', await stage.locator('.tip').isVisible());
check('four food security pillars and three other outcomes',
	await picture.locator('.group[data-group=security] .token').count() === 4 &&
	await picture.locator('.group[data-group=outcomes] .token').count() === 3);
check('the same map becomes interactive', await stage.evaluate(node => !node.inert && !node.style.clipPath));
check('plan name is empty', (await title.inputValue()) === '');
const fit = await page.evaluate(() => [
	document.querySelector('.planner-board').offsetHeight,
	document.querySelector('main').clientHeight
]);
check('the board fits a 1440x900 window', fit[0] <= fit[1], `${fit[0]} of ${fit[1]} px`);
check('the map opens without the guidance banner', !(await page.getByText('Choose a place or symbol to begin your plan').count()));
await wording('first screen');

// Picking a part
await clickPart('production');
await popover.waitFor();
check('clicking a part adds it', await pressed(part('production')));
check('opening a component directly from the drawing flips its card', await popover.getAttribute('data-flip') === '');
check(
	'and opens its popover',
	(await popover.getAttribute('aria-label')) === 'Production' &&
		(await popover.getAttribute('role')) === 'dialog'
);
check('expanded reading panel has room for larger type', await popover.evaluate(node =>
	node.clientWidth > 420 && parseFloat(getComputedStyle(node).fontSize) >= 16));
const centred = await popover.evaluate(async (node) => {
	await Promise.all(node.getAnimations().map((animation) => animation.finished));
	const { left, width, top, height } = node.getBoundingClientRect();
	return Math.abs(left + width / 2 - innerWidth / 2) < 3 && Math.abs(top + height / 2 - innerHeight / 2) < 3;
});
check('component details stay centered and have square corners', centred && await popover.evaluate(node =>
	getComputedStyle(node.querySelector('.world-card-face')).borderRadius === '0px'));
const cardSurface = () => popover.locator('.world-card-face').evaluate(node => getComputedStyle(node).backgroundColor);
const componentSurface = await cardSurface();
const measure = popover.locator('[data-measure]');
const measureCount = await measure.count();
check('indicators suggested for the part', measureCount > 0 && measureCount <= 4, `${measureCount}`);
const suggested = await measure.evaluateAll(nodes => nodes.map(node => node.dataset.measure));
const first = suggested[0];
await popover.locator('summary').click();
await wording('part popover');
const back = (label) => popover.getByRole('button', { name: `Back to ${label}`, exact: true }).click();
const ref = 'indicator:self_sufficiency_ratio';
await measure.first().click();
await popover.getByLabel('Add a method').waitFor();
check('a diagram indicator opens immediately', (await popover.getAttribute('aria-label')) === cardById.get(first).label);
check('it is linked to the part in the stored plan', (await storedCard(first))?.targets.join() === 'production');
check('the part carries a badge', (await part('production').locator('.badge text').textContent()) === '1');
check('the indicator count contrasts with the badge', await part('production').locator('.badge').evaluate(node =>
	getComputedStyle(node.querySelector('circle')).fill !== getComputedStyle(node.querySelector('text')).fill));
await popover.getByRole('button', { name: 'Unlink from Production' }).click();
const unlinked = await storedCard(first);
check('unlinking keeps the indicator card', unlinked && unlinked.targets.length === 0);
await back('Production');
await measure.first().click();
await popover.getByRole('button', { name: 'Production', exact: true }).click();
check('a linked component chip returns to the component that opened the indicator',
	(await popover.getAttribute('aria-label')) === 'Production' &&
		!(await popover.getByRole('button', { name: `Back to ${cardById.get(first).label}`, exact: true }).count()));
check('returning to that component from the indicator skips the flip', await popover.getAttribute('data-flip') === null);
check('the component shows its linked indicator', await measure.first().getAttribute('data-chosen') === '');
await escape();
check('Escape restores focus to the diagram component',
	(await page.evaluate(() => document.activeElement?.getAttribute('data-part'))) === 'production');

// Follow the full chain using the diagram alone.
await clickPart('production');
const diagramRef = popover.locator(`[data-measure="${ref}"]`);
await popover.locator('h2').filter({ hasText: 'Production' }).waitFor();
if (await diagramRef.count()) await diagramRef.click();
else await popover.getByLabel('Choose an indicator').selectOption(ref);
await popover.getByText('Indicator', { exact: true }).waitFor();
const indicatorSurface = await cardSurface();
const example = cardById.get(ref).items[0].name;
await popover.getByText('Examples', { exact: true }).click();
const examples = popover.locator('[data-examples] input[type="checkbox"]');
await examples.first().check();
await examples.nth(1).check();
check('examples stay open for multiple selections and have no filter',
	await examples.first().isVisible() && await examples.first().isChecked() &&
		await examples.nth(1).isChecked() && await popover.getByRole('searchbox').count() === 0);
await examples.nth(1).uncheck();
check('a ticked example is stored', (await storedCard(ref))?.items.join() === example, example);
check('component dropdown uses plain names', !(await popover.getByLabel('Link indicator to a part').innerText()).includes('(add to plan)'));
const methodSelect = popover.getByLabel('Add a method');
const method = await methodSelect.locator('option[value]:not([disabled])').first().getAttribute('value');
await methodSelect.selectOption(method);
await popover.getByLabel('Add a data input').waitFor();
await popover.getByText('Method', { exact: true }).waitFor();
const methodSurface = await cardSurface();
check('method selection opens and links the method', (await storedCard(ref))?.links.includes(method));
const addIndicator = popover.getByRole('combobox', { name: 'Add indicator', exact: true });
const upstream = await addIndicator.locator('option[value]:not([disabled])').first().getAttribute('value');
await addIndicator.selectOption(upstream);
check('Used by can link another indicator from the method card', (await storedCard(upstream))?.links.includes(method));
await popover.getByRole('button', { name: `Unlink ${cardById.get(upstream).label}`, exact: true }).click();
check('unlinking from Used by drops the same relation', !(await storedCard(upstream))?.links.includes(method));
const dataSelect = popover.getByLabel('Add a data input');
check('dropdown placeholder and choices match the card surface', await dataSelect.evaluate((select) => {
	const placeholder = getComputedStyle(select.options[0]);
	const choice = getComputedStyle([...select.options].find((option) => !option.disabled && option.value));
	return placeholder.backgroundColor === choice.backgroundColor && choice.backgroundColor === getComputedStyle(select).backgroundColor;
}));
const data = await dataSelect.locator('option[value]:not([disabled])').first().getAttribute('value');
await dataSelect.selectOption(data);
await popover.getByText('Used by', { exact: true }).waitFor();
await popover.getByText('Data', { exact: true }).waitFor();
check('each level of the map-to-data chain has a distinct card surface',
	new Set([componentSurface, indicatorSurface, methodSurface, await cardSurface()]).size === 4);
check('data selection opens and links the data card', (await storedCard(method))?.links.includes(data));
const dataset = cardById.get(data).items[0].name;
const matrix = popover.getByRole('table', { name: 'Dataset inputs by method' });
const cell = (name, label) => matrix.getByRole('checkbox', { name: `${name} for ${label}`, exact: true });
check('opening data from a method brings up its dataset matrix', await matrix.isVisible());
const firstAssignment = cell(dataset, cardById.get(method).label);
await firstAssignment.click({ position: { x: 4, y: 4 } });
const firstCell = firstAssignment.locator('..');
check('clicking the edge of a matrix cell fills the whole cell and shows a tick',
	await firstAssignment.isChecked() && await firstCell.evaluate((node) => {
		const cell = node.closest('td');
		return node.classList.contains('checked') && node.querySelector('svg') &&
			node.offsetWidth === cell.clientWidth && node.offsetHeight === cell.clientHeight;
	}));
const planAssignment = cell(dataset, 'plan');
await planAssignment.press('Space');
check('a matrix checkbox can be selected with the keyboard', await planAssignment.isChecked());
check('a dataset used by both the plan and a method is counted once',
	await popover.getByText('Datasets · 1 selected', { exact: true }).isVisible());
const addMethod = popover.getByRole('combobox', { name: 'Add method', exact: true });
const secondMethod = await addMethod.locator('option[value]:not([disabled])').first().getAttribute('value');
await addMethod.selectOption(secondMethod);
check('adding an upstream method creates a column and leaves the first choice intact',
	await cell(dataset, cardById.get(method).label).isChecked() &&
		!(await cell(dataset, cardById.get(secondMethod).label).isChecked()));
const secondDataset = cardById.get(data).items[1].name;
const sharedAssignment = cell(dataset, cardById.get(secondMethod).label);
await sharedAssignment.check();
check('assigning the same dataset to another method keeps the unique count',
	await popover.getByText('Datasets · 1 selected', { exact: true }).isVisible());
await cell(secondDataset, cardById.get(secondMethod).label).check();
await sharedAssignment.uncheck();
await planAssignment.press('Space');
check('two distinct datasets are still counted after removing repeat assignments',
	await popover.getByText('Datasets · 2 selected', { exact: true }).isVisible());
check('the matrix saves independently for each method and keeps the general plan separate',
	(await storedCard(method))?.inputItems?.[data]?.includes(dataset) &&
		(await storedCard(secondMethod))?.inputItems?.[data]?.includes(secondDataset) &&
		!(await storedCard(data))?.items.includes(dataset) && !(await cell(dataset, 'plan').isChecked()) &&
		await popover.getByRole('searchbox').count() === 0);
await back(cardById.get(method).label);
check('method details show the data category without repeating a named dataset',
	(await popover.innerText()).includes(cardById.get(data).label) &&
		!(await popover.innerText()).includes(dataset));
await back(cardById.get(ref).label);
await popover.getByRole('button', { name: 'Unlink from Production' }).click();
await back('Production');
check('the whole chain returns to the component without opening the shelf', !(await tray.count()) && (await popover.getAttribute('aria-label')) === 'Production');
await escape();

// The full library is available without an extra step.
await panel('library');
for (const [kind, label] of [['method', 'Methods'], ['data', 'Data'], ['indicator', 'Indicators']]) {
	await tray.getByRole('button', { name: label, exact: true }).click();
	check('the library shows every ' + kind + ' card by default', await tray.locator('[data-chip]').count() === cardsOfKind(kind));
}
const chip = (ref) => tray.locator(`[data-chip="${ref}"]`);
const grip = (ref) => chip(ref).locator('[data-drag-handle]');
const rail = tray.locator('.library-scroll');
const pageScroll = await page.locator('main').evaluate(node => node.scrollTop);
const shelfTop = await tray.evaluate(node => node.getBoundingClientRect().top);
await rail.hover();
await page.mouse.wheel(0, 340);
await page.waitForFunction(() => document.querySelector('.library-scroll').scrollLeft > 50);
check('trackpad wheel over the rail scrolls cards without moving the page', await page.locator('main').evaluate(node => node.scrollTop) === pageScroll);
check('the Library card strip scrolls independently of its shelf', await tray.evaluate((node, top) => {
	node.scrollTop = 90;
	node.scrollLeft = 90;
	return node.scrollLeft === 0 && node.scrollTop === 0 && node.getBoundingClientRect().top === top;
}, shelfTop));
const nextCards = tray.getByRole('button', { name: 'Next cards' });
const beforeArrow = await rail.evaluate(node => node.scrollLeft);
await nextCards.click();
await page.waitForFunction(left => document.querySelector('.library-scroll').scrollLeft > left, beforeArrow);
check('the library also has arrow controls', true);
const search = tray.getByRole('searchbox');
await search.fill(cardById.get(ref).label);
check('library search has one focus border', await search.evaluate(node => getComputedStyle(node).outlineStyle === 'none'));
await chip(ref).click();
await popover.waitFor();
check('the library still opens the chosen indicator with its examples', (await popover.getAttribute('aria-label')) === cardById.get(ref).label &&
	(await chip(ref).getAttribute('data-chosen')) === '' && (await chip(ref).innerText()).includes('1'));
await wording('card popover');
await escape();
await search.fill('');

// Drag to link
await dragTo(chip(ref), part('availability').locator('.disc'), async () => {
	check('a ghost follows the pointer', await page.locator('[data-ghost]').isVisible());
	check(
		'the part under it is marked as the drop target',
		(await part('availability').getAttribute('class')).includes('drop')
	);
});
await page.waitForTimeout(300);
check('dropping adds the part', await pressed(part('availability')));
check(
	'dropping links the indicator',
	(await storedCard(ref))?.targets.includes('availability'),
	(await storedCard(ref))?.targets.join()
);
check('the ghost is gone', (await page.locator('[data-ghost]').count()) === 0);
check('a drag opens no popover', (await popover.count()) === 0);
const before = JSON.stringify(await stored());
await dragTo(grip(ref), title);
check('dropping outside the picture does nothing', JSON.stringify(await stored()) === before);
await dragTo(grip(ref), part('production').locator('.tag .mark'));
check(
	'a second drop, on a drawn thing, adds a second link',
	(await storedCard(ref))?.targets.join() === 'availability,production'
);
await title.hover();
await chip(ref).hover();
check(
	'hovering a chip lights what it measures',
	(await part('production').getAttribute('class')).includes('lit') &&
		(await part('availability').getAttribute('class')).includes('lit')
);
await part('availability').locator('.disc').hover();
check(
	'hovering a part marks its indicator chips',
	(await chip(ref).getAttribute('data-linked')) === ''
);

// Dragging from the list of all cards
check(
	'All lists every indicator, the catch-all last',
	(await tray.locator('[data-chip]').count()) === cardsOfKind('indicator') &&
		(await tray.locator('[data-chip]').last().getAttribute('data-chip')) === 'indicator:other'
);
await wording('all indicators');
const dragged = 'indicator:transport_distance';
await dragTo(grip(dragged), part('access').locator('.disc'));
check(
	'an indicator can be dragged out of the list',
	(await storedCard(dragged))?.targets.join() === 'access' && (await popover.count()) === 0
);

// Removing a part
await clickPart('access');
check('clicking a chosen part opens it again', (await pressed(part('access'))) && (await popover.count()) === 1);
await popover.getByRole('button', { name: 'Remove', exact: true }).click();
await page.waitForTimeout(600);
const afterRemoval = await storedCard(dragged);
check(
	'removing a part from its popover drops its links, not the card',
	!(await pressed(part('access'))) && afterRemoval && afterRemoval.targets.length === 0
);

// Card popover: unlink and remove
await chip(dragged).click();
await popover.getByRole('button', { name: 'Remove', exact: true }).click();
check('Remove drops a card', !(await storedCard(dragged)));
await chip(ref).click();
await popover.getByRole('button', { name: 'Availability', exact: true }).click();
check('a linked component opens from a Library indicator and offers a way back',
	(await popover.getAttribute('aria-label')) === 'Availability' &&
		await popover.getByRole('button', { name: `Back to ${cardById.get(ref).label}`, exact: true }).isVisible() &&
		await popover.getAttribute('data-flip') === null);
await back(cardById.get(ref).label);
await popover.getByRole('button', { name: 'Unlink from Production' }).click();
check('a link can be removed in the popover', (await storedCard(ref))?.targets.join() === 'availability');
await escape();

// Keyboard
await part('environmental').focus();
await page.keyboard.press('Enter');
await popover.waitFor();
check('Enter on a part adds it and opens the popover', await pressed(part('environmental')));
await escape();

// A single tooltip pairs the title with the explanation without clipping the map.
check('surrounding map tokens have no permanent plus or check marker',
	await part('transformative').locator('.mark, .tip-mark').count() === 0);
for (const [id, marker] of [
	['production', '.mark'], ['transformative', '.disc'], ['social', '.disc'], ['environmental', '.disc']
]) {
	const record = content.elements.find((entry) => entry.id === id);
	await part(id).locator(marker).hover();
	const tip = stage.getByRole('tooltip');
	await tip.waitFor();
	check(`${record.label} keeps its title and explanation in view`,
		(await tip.innerText()).includes(record.label) && (await tip.innerText()).includes(record.short) &&
		await tip.evaluate((node) => {
			const rect = node.getBoundingClientRect();
			return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
		}));
	if (id === 'production') {
		check('the activity uses one card for its title, description and selection mark',
			await tip.locator('.tip-mark').count() === 1 && await pressed(part(id)));
	} else {
		check(`${record.label} shows the selection mark in its tooltip`,
			await tip.locator('.tip-mark').innerText() === (await pressed(part(id)) ? '✓' : '+'));
	}
	await page.mouse.move(50, 230);
}

// The labeled map and Your plan share the same selection.
check('the diagram and two planner tools are visible', await page.locator('[data-open]').count() === 2);
await clickPart('stability');
await popover.waitFor();
await escape();
await panel('plan');
check('the selected component is listed in Your plan', await tray.locator('[data-selected="stability"]').count() === 1);
await tray.locator('[data-selected="stability"]').click();
await page.getByRole('dialog', { name: 'Stability', exact: true }).waitFor();
check('opening a component from Your plan skips the flip', await popover.getAttribute('data-flip') === null);
await escape();
await legend.getByLabel('Plan note').fill(NOTE);
await panel('plan');
check('the shelf collapses', !(await tray.count()));

// Title block and goal
await title.fill(NAME);
await page.locator('[data-goal]').click();
await popover.getByLabel('What this plan is for').fill(GOAL);
const actor = content.actors.find((entry) => entry.id === 'distributors');
await popover.locator(`[data-actor="${actor.id}"]`).click();
await popover.locator(`[data-topic="${content.topics[0].id}"]`).click();
await wording('goal popover');
await escape();
const goalLine = await page.locator('[data-goal]').innerText();
check(
	'the title block shows the objective and who is planning',
	goalLine.includes(GOAL) && goalLine.includes(`Planned as ${actor.label}`)
);
check("the actor's activities are added", await pressed(part('distribution')));

// Reload
const saved = await stored();
await page.reload();
await title.waitFor({ timeout: 90000 });
check('stored edits bypass the reveal', !(await opening.count()));
await panel('plan');
await legend.waitFor();
check('after reload: plan name', (await title.inputValue()) === NAME);
check('after reload: same plan', JSON.stringify(await stored()) === JSON.stringify(saved));
check('the collaboration editor has been retired', !(await page.getByText('Proposed collaborations').count()));
check('Your plan keeps card rows behind three category boxes',
	await legend.locator('[data-plan-group]').count() === 3 && await legend.locator('[data-row]').count() === 0);
for (const kind of ['indicator', 'method', 'data']) {
	await legend.locator(`[data-plan-group="${kind}"]`).click();
	await popover.waitFor();
	const count = saved.cards.filter(({ ref }) => cardById.get(ref).kind === kind).length;
	check(`the ${kind} box shows all ${count} selections`, await popover.locator('[data-row]').count() === count);
	if (kind === 'indicator') {
		const row = await popover.locator(`[data-row="${ref}"]`).innerText();
		check('the Indicators summary shows what the indicator measures',
			row.includes(cardById.get(ref).label) && row.includes('Availability') &&
			!row.includes(example) && !row.includes(cardById.get(method).label));
	}
	if (kind === 'method') {
		const row = await popover.locator(`[data-row="${method}"]`).innerText();
		check('the Methods summary shows indicators that use the method',
			row.includes(cardById.get(ref).label) && !row.includes(cardById.get(data).label) && !row.includes(dataset));
	}
	if (kind === 'data') {
		const row = await popover.locator(`[data-row="${data}"]`).innerText();
		check('the Data summary shows both methods without listing named datasets',
			row.includes(cardById.get(method).label) && row.includes(cardById.get(secondMethod).label) &&
			!row.includes(dataset) && !row.includes(secondDataset));
	}
	await escape();
}
check(
	'unselected tokens stay available for editing',
	!(await pressed(part('social'))) && await pressed(part('availability'))
);
check('the plan-wide note survives reload', await legend.getByLabel('Plan note').inputValue() === NOTE);
await wording('Your plan');

// Downloads
const csv = await download('Download table (CSV)');
const table = (await readFile(csv.target, 'utf8')).trim().split('\r\n');
check('CSV has Measures, Sources and Measured by columns',
	table[0].includes('Measures') && table[0].includes('Sources') && table[0].includes('Measured by'), table[0].slice(1));
check('the component row names the indicator that measures it',
	table.some((line) => line.startsWith('Outcomes,Availability,') && line.split(',').at(-1).includes(cardById.get(ref).label)));
check('the CSV uses plain wording for category citations',
	table.some((line) => line.includes('Studies using this ')) && !table.some((line) => /card-level/i.test(line)));
check('CSV includes a study citation on the indicator row',
	table.some((line) => line.includes(cardById.get(ref).label) && line.includes('https://doi.org/')));
check('CSV cites the named dataset on its method row',
	table.some((line) => line.startsWith(`Methods,${cardById.get(method).label},`) && line.includes(`“${dataset}” from`)));
check('CSV lists a dataset under Chosen examples on its data row with the method name',
	table.some((line) => line.startsWith('Data,') && line.includes(cardById.get(data).label) &&
		line.includes(`${cardById.get(method).label}: ${dataset}`)));
check(
	'CSV has one row per element and card, plus the plan note',
	table.length === 2 + saved.elements.length + saved.cards.length,
	`${table.length - 1} rows`
);
check(
	'CSV holds the link and the quoted note',
	table.some((line) => line.includes('Availability') && line.includes(cardById.get(method).label)) &&
		table.some((line) => line.includes(cardById.get(data).label) && line.includes(dataset)) &&
		table.some((line) => line.includes('"Start with maize, ""then"" rice"'))
);
const file = await download('Save plan file', legend);
const planFile = JSON.parse(await readFile(file.target, 'utf8'));
check('plan file downloads', planFile.version === 3 && file.size > 100, `${file.size} bytes`);
const printCheck = page.waitForFunction(() => document.querySelector('[data-plan-summary]')?.textContent?.trim() || null);
const [png, printSnapshot] = await Promise.all([download('Download picture (PNG)'), printCheck]);
const summary = await printSnapshot.jsonValue();
check('the PNG layout includes the selected data and plan note below the diagram', summary.includes(dataset) && summary.includes(NOTE));
const header = await readFile(png.target);
const [width, height] = [header.readUInt32BE(16), header.readUInt32BE(20)];
check(
	'PNG downloads, drawn at the fixed width',
	png.size > 50000 && width === 2800,
	`${png.size} bytes, ${width}x${height}, ${png.target}`
);
check(
	'the board is back to normal after drawing',
	await page.evaluate(() => {
		const board = document.querySelector('.planner-board');
		return !('exporting' in board.dataset) && !board.style.width;
	})
);

// Start over and open the file
await page.getByRole('button', { name: 'Start over' }).first().click();
await page.getByRole('dialog').getByRole('button', { name: 'Start over' }).click();
await page.waitForTimeout(300);
check(
	'Start over clears the plan',
	await opening.isVisible() && (await stored()).elements.length === 0
);
await page.locator('[data-skip]').click();
check('skip opens the empty planner', (await title.inputValue()) === '');
await page.locator('input[type="file"]').setInputFiles(file.target);
await page.waitForFunction(name => document.querySelector('.world-title').value === name, NAME);
await panel('plan');
await legend.waitFor();
const opened = await stored();
check(
	'plan file round-trips',
	['title', 'note', 'profile', 'elements', 'cards'].every(
		(key) => JSON.stringify(opened[key]) === JSON.stringify(planFile[key])
	)
);

const version2 = {
	format: 'fis-foodshed-plan',
	version: 2,
	title: 'Old board plan',
	profile: { actor: null, objective: 'Old goal', topics: [], outcomes: ['access'], capacities: [] },
	scope: ['access', 'distribution'],
	cards: [
		{ id: 'card-1', type: 'card', ref, x: 0, y: 0, note: 'kept' },
		{ id: 'card-2', type: 'card', ref: 'indicator:gone', x: 0, y: 0, note: '' },
		{ id: 'note-1', type: 'note', ref: null, x: 0, y: 0, note: 'free note' }
	],
	links: []
};
const upload = (name, data) =>
	page.locator('input[type="file"]').setInputFiles({
		name,
		mimeType: 'application/json',
		buffer: Buffer.from(data)
	});
await upload('old.json', JSON.stringify(version2));
await alert.waitFor();
await panel('plan');
check(
	'version 2 file opens',
	(await title.inputValue()) === 'Old board plan' &&
		(await pressed(part('access'))) &&
		(await pressed(part('distribution'))) &&
		await legend.locator('[data-plan-group="indicator"]').isEnabled()
);
check('version 2 file reports what was left out', (await alert.innerText()).startsWith('2 choices'));
check('version 2 cards get no targets', (await storedCard(ref))?.targets.length === 0);
await upload('wrong.json', '{"hello": 1}');
await page.waitForTimeout(300);
check(
	'a file that is not a plan shows a message',
	(await alert.innerText()) === 'This file is not a foodshed plan.'
);
await page.getByRole('button', { name: 'Dismiss message' }).click();

// A phone: the entire map fits and touch works.
const phone = await browser.newContext({
	viewport: { width: 390, height: 844 },
	hasTouch: true,
	isMobile: true
});
const small = await phone.newPage();
small.on('pageerror', (error) => errors.push(`phone page: ${error.message}`));
await small.goto(`${BASE}/foodshed/planner`);
await small.locator('[data-part="production"]').waitFor({ timeout: 90000 });
const touch = await phone.newCDPSession(small);
const swipe = (type, y, x = 195) => touch.send('Input.dispatchTouchEvent', {
	type, touchPoints: y ? [{ x, y }] : []
});
const mobileSeed = await small.locator('[data-place]').boundingBox();
const mobileRegion = await small.locator('[data-reveal]').boundingBox();
const mobileBoundary = await small.locator('[data-boundary]').boundingBox();
const [mobileCenterX, mobileCenterY] = centerOf(mobileBoundary);
const [seedX, seedY] = centerOf(mobileSeed);
const [parkX, parkY] = parkingPoint(mobileSeed, mobileRegion, [mobileCenterX, mobileCenterY]);
await swipe('touchStart', seedY, seedX);
for (let i = 1; i <= 4; i++) await swipe('touchMove', seedY + (parkY - seedY) * i / 4, seedX + (parkX - seedX) * i / 4);
await swipe('touchEnd');
await small.waitForTimeout(300);
const resting = await small.locator('[data-place]').boundingBox();
check('phone: lifting a finger leaves the grain in place',
	Math.abs(centerOf(resting)[0] - parkX) < 2 && Math.abs(centerOf(resting)[1] - parkY) < 2);
const mobileThreshold = Math.min(245, mobileRegion.width * .29, mobileRegion.height * .32);
const mobileOrbit = mobileThreshold * .94;
const restingX = resting.x + resting.width / 2;
const restingY = resting.y + resting.height / 2;
await swipe('touchStart', restingY, restingX);
for (let step = 1; step <= 12; step++) {
	const fraction = step / 12;
	await swipe('touchMove', restingY + (mobileCenterY - restingY) * fraction,
		restingX + (mobileCenterX - restingX) * fraction);
}
for (let index = 0; index <= 204; index++) {
	const angle = index * Math.PI * 2 * 2.1 / 204;
	await swipe('touchMove', mobileCenterY + Math.sin(angle) * mobileOrbit,
		mobileCenterX + Math.cos(angle) * mobileOrbit);
}
await swipe('touchEnd');
await small.locator('[data-reveal]').waitFor({ state: 'detached' });
check('phone: sweeping opens without selecting anything', !(await small.locator('[data-part][aria-pressed=true]').count()));
const widths = await small.evaluate(() => {
	const main = document.querySelector('main');
	const scroller = document.querySelector('[data-stage] > div');
	return [main.scrollWidth, main.clientWidth, scroller.scrollWidth, scroller.clientWidth];
});
check(
	'phone: the full map fits without sideways scrolling',
	widths[0] <= widths[1] && widths[2] <= widths[3] && widths[3] < 400,
	widths.join(' / ')
);
await small.locator('[data-part="production"] .tag .mark').tap();
await small.locator('.world-pop').waitFor();
await small.locator('.world-pop').evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
const box = await small.locator('.world-pop').boundingBox();
check(
	'phone: the popover stays on screen',
	box.x >= 0 && box.x + box.width <= 390,
	`x ${Math.round(box.x)}, width ${Math.round(box.width)}`
);
await small.getByRole('button', { name: 'Close details' }).tap();
await small.locator('[data-open="library"]').tap();
const phoneRail = small.locator('.library-scroll');
const railBox = await phoneRail.boundingBox();
const swipeY = railBox.y + 42;
await swipe('touchStart', swipeY, railBox.x + railBox.width * .8);
for (let step = 1; step <= 12; step++) {
	await swipe('touchMove', swipeY, railBox.x + railBox.width * (.8 - .55 * step / 12));
}
await swipe('touchEnd');
await small.waitForFunction(() => document.querySelector('.library-scroll').scrollLeft > 20);
check('phone: swiping cards scrolls the library without starting a drag', !(await small.locator('[data-ghost]').count()));
const mobileHandle = small.locator(`[data-chip="${ref}"] [data-drag-handle]`);
await mobileHandle.scrollIntoViewIfNeeded();
const mobileFrom = await mobileHandle.boundingBox();
const mobileTo = await small.locator('[data-part="availability"] .disc').boundingBox();
const fromX = mobileFrom.x + mobileFrom.width / 2;
const fromY = mobileFrom.y + mobileFrom.height / 2;
const toX = mobileTo.x + mobileTo.width / 2;
const toY = mobileTo.y + mobileTo.height / 2;
await swipe('touchStart', fromY, fromX);
for (let step = 1; step <= 12; step++) {
	await swipe('touchMove', fromY + (toY - fromY) * step / 12, fromX + (toX - fromX) * step / 12);
}
await swipe('touchEnd');
check('phone: the grip drags an indicator onto the diagram', await pressed(small.locator('[data-part="availability"]')));
await phone.close();

const quiet = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1024, height: 768 } });
await quiet.goto(`${BASE}/foodshed/planner`);
await quiet.locator('[data-place]').focus();
await quiet.keyboard.press('Enter');
check('keyboard placement unlocks the boundary', await quiet.locator('[data-reveal][data-held]').count() === 1);
await quiet.locator('[data-skip]').focus();
await quiet.keyboard.press('Enter');
await quiet.getByLabel('Plan name').fill(NAME);
await quiet.reload();
await quiet.getByLabel('Plan name').waitFor();
check('keyboard skip and reload preserve a name-only plan', await quiet.getByLabel('Plan name').inputValue() === NAME);
for (const element of content.elements.filter((entry) => entry.doi)) {
	await quiet.locator(`[data-part="${element.id}"] .disc`).click();
	const details = quiet.locator('.world-pop details');
	await details.locator('summary').click();
	const citation = details.locator(`a[href="https://doi.org/${element.doi}"]`);
	check(`${element.label} links the named source once`,
		await citation.count() === 1 &&
		await citation.innerText() === (element.source || element.items_source) &&
		!(await details.innerText()).includes(element.doi));
	await quiet.keyboard.press('Escape');
	await details.waitFor({ state: 'detached' });
}
await quiet.close();

const home = await browser.newPage({ viewport: { width: 390, height: 844 } });
await home.goto(BASE);
const slogan = home.getByRole('heading', { name: 'Connecting data for resilient food systems', exact: true });
await slogan.waitFor();
check('the homepage uses the three optically aligned Inter headline lines', await slogan.evaluate(async (node) => {
	const main = document.querySelector('main');
	const expected = ['CONNECTING DATA FOR', 'RESILIENT', 'FOOD SYSTEMS'];
	await Promise.all([300, 500, 800].map((weight) => document.fonts.load(`${weight} 48px "Inter Variable"`)));
	const pen = document.createElement('canvas').getContext('2d');
	const edges = [...node.children].map((line, index) => {
		const style = getComputedStyle(line);
		// Measured large: at phone sizes Chromium rounds each letter to whole pixels.
		const setWeight = (weight) => (pen.font = `${weight} ${parseFloat(style.fontSize) * 10}px ${style.fontFamily}`);
		pen.letterSpacing = `${parseFloat(style.letterSpacing) * 10}px`;
		const x = line.getBoundingClientRect().left;
		const text = line.innerText.trim();
		// "DATA" is heavier than the rest of its line.
		const word = line.querySelector('.hero-data');
		const [before, after] = word ? text.split(word.innerText) : ['', text];
		let start = 0;
		if (word) {
			setWeight(style.fontWeight);
			start = pen.measureText(before).width;
			setWeight(getComputedStyle(word).fontWeight);
			start += pen.measureText(word.innerText).width;
		}
		setWeight(style.fontWeight);
		const first = pen.measureText(before || after);
		const last = pen.measureText(after);
		return { correct: text === expected[index] && style.fontWeight === (index === 0 ? '300' : '800'),
			left: x - first.actualBoundingBoxLeft / 10, right: x + (start + last.actualBoundingBoxRight) / 10 };
	});
	const spread = (side) => Math.max(...edges.map((line) => line[side])) - Math.min(...edges.map((line) => line[side]));
	return main.scrollWidth === main.clientWidth && getComputedStyle(node).whiteSpace === 'nowrap' &&
		edges.length === 3 && edges.every((line) => line.correct) && spread('left') <= 2 && spread('right') <= 2;
}));
const contour = home.locator('[data-foodshed-contour]');
const contourPath = contour.locator('.foodshed-contour__path');
await contourPath.waitFor();
const inkLineFloats = () => contour.evaluate(node => {
	const paths = node.querySelectorAll('path');
	const hero = node.closest('.home-hero').getBoundingClientRect();
	const path = paths[0].getBoundingClientRect();
	const style = getComputedStyle(paths[0]);
	return paths.length === 1 && /^M [^Z]+ Z M [^Z]+ Z$/.test(paths[0].getAttribute('d')) && path.width > 0 &&
		path.left >= hero.left && path.right <= hero.right && path.top >= hero.top && path.bottom <= hero.bottom &&
		style.fill !== 'none' && style.stroke === 'none' && style.strokeDasharray === 'none' &&
		node.getAttribute('aria-hidden') === 'true' && getComputedStyle(node).pointerEvents === 'none';
});
check('the ink line floats behind the phone headline too', await inkLineFloats());
await home.setViewportSize({ width: 1512, height: 860 });
await home.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
check('one closed filled ink line floats within the hero', await inkLineFloats());
let previous = centerOf(await contourPath.boundingBox());
let travelled = 0;
for (let step = 0; step < 4; step++) {
	await home.waitForTimeout(200);
	const next = centerOf(await contourPath.boundingBox());
	travelled += Math.hypot(next[0] - previous[0], next[1] - previous[1]);
	previous = next;
}
check('the landing blob visibly travels through the hero', travelled >= 25, `${Math.round(travelled)} px in 800 ms`);
await home.emulateMedia({ reducedMotion: 'reduce' });
await home.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const staticContour = await contourPath.getAttribute('d');
const stillBox = await contourPath.boundingBox();
await home.mouse.move(stillBox.x - 40, stillBox.y + stillBox.height / 2);
await home.mouse.move(stillBox.x + stillBox.width / 2, stillBox.y + stillBox.height / 2, { steps: 8 });
await home.waitForTimeout(140);
check('the landing blob respects reduced motion', await contourPath.getAttribute('d') === staticContour);
await home.mouse.move(0, 0);
await home.emulateMedia({ reducedMotion: 'no-preference' });

/** The outer outline: its points, area and centroid, and where the hero is. */
const contourShape = () => contourPath.evaluate((node) => {
	const numbers = node.getAttribute('d').split('Z')[0].match(/-?\d+(\.\d+)?/g).map(Number);
	const hero = node.closest('.home-hero').getBoundingClientRect();
	const points = [];
	for (let i = 6; i + 1 < numbers.length; i += 6) points.push([numbers[i], numbers[i + 1]]);
	let twice = 0, x = 0, y = 0;
	points.forEach(([ax, ay], i) => {
		const [bx, by] = points[(i + 1) % points.length];
		const cross = ax * by - bx * ay;
		twice += cross;
		x += (ax + bx) * cross;
		y += (ay + by) * cross;
	});
	const centre = [x / (3 * twice), y / (3 * twice)];
	return { points, centre, area: Math.abs(twice) / 2, hero: { x: hero.left, y: hero.top },
		roomy: centre[0] > 370 && centre[0] < hero.width - 370 };
});
const turnBetween = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** Reach of the outline from its centroid in one direction. */
const reachAt = ({ points, centre: [x, y] }, angle) => {
	const nearest = points.reduce((best, point) =>
		turnBetween(Math.atan2(point[1] - y, point[0] - x), angle) <
		turnBetween(Math.atan2(best[1] - y, best[0] - x), angle) ? point : best);
	return Math.hypot(nearest[0] - x, nearest[1] - y);
};
/** Where a ray from a fixed spot leaves the outline, however the blob has moved. */
const crossing = ({ points }, [x, y], angle) => Math.max(0, ...points.map(([ax, ay], i) => {
	const [bx, by] = points[(i + 1) % points.length];
	const [ex, ey, ux, uy] = [bx - ax, by - ay, Math.cos(angle), Math.sin(angle)];
	const determinant = ex * uy - ey * ux;
	const along = (ux * (ay - y) - uy * (ax - x)) / determinant;
	const out = (ex * (ay - y) - ey * (ax - x)) / determinant;
	return along >= 0 && along < 1 ? out : 0;
}));
let earlier = await contourShape();
for (let wait = 0; wait < 80 && !earlier.roomy; wait++) {
	await home.waitForTimeout(150);
	earlier = await contourShape();
}
// Pinch a full side that it is drifting towards, along a line fixed on the screen
// as a hand would draw it: chasing the centre would push the whole blob along.
await home.waitForTimeout(150);
const originalShape = await contourShape();
const heading = originalShape.centre[0] > earlier.centre[0] ? 0 : Math.PI;
const side = [-3, -2, -1, 0, 1, 2, 3].map((k) => heading + (k * Math.PI) / 36)
	.reduce((best, angle) => crossing(originalShape, originalShape.centre, angle) >
		crossing(originalShape, originalShape.centre, best) ? angle : best);
const rim = crossing(originalShape, originalShape.centre, side);
const areas = [];
for (let step = 0; step <= 24; step++) {
	areas.push((await contourShape()).area);
	const distance = rim + 50 - (125 * step) / 24;
	await home.mouse.move(originalShape.hero.x + originalShape.centre[0] + Math.cos(side) * distance,
		originalShape.hero.y + originalShape.centre[1] + Math.sin(side) * distance);
	await home.waitForTimeout(16);
}
await home.waitForTimeout(100);
const pinched = await contourShape();
await home.mouse.move(0, 0);
await home.waitForTimeout(320);
const released = await contourShape();
areas.push(pinched.area, released.area);
const meanRadius = Math.sqrt(originalShape.area / Math.PI);
const directions = Array.from({ length: 72 }, (_, i) => (i / 72) * Math.PI * 2);
const change = (shape, angle) => (reachAt(shape, angle) - reachAt(originalShape, angle)) / meanRadius;
const dentDepth = rim - crossing(pinched, originalShape.centre, side);
const bulge = Math.max(...directions.filter((angle) => turnBetween(angle, side) > Math.PI / 2)
	.map((angle) => change(pinched, angle)));
const drifted = Math.max(...areas.map((area) => Math.abs(area / originalShape.area - 1)));
check('a pinch keeps the area of the blob', drifted < .02, `${(drifted * 100).toFixed(2)}%`);
check('a pinch dents one side and grows a bulge elsewhere', dentDepth > 30 && bulge > .06,
	`dent ${Math.round(dentDepth)} px, bulge ${bulge.toFixed(2)} of the mean radius`);
const kept = Math.max(...directions.map((angle) => Math.abs(change(released, angle))));
check('the landing blob keeps its new shape just after the pointer leaves', kept > .1, `${kept.toFixed(2)}`);
const isDark = () => home.evaluate(() => document.documentElement.classList.contains('dark'));
await home.getByRole('button', { name: 'Switch to dark mode' }).click();
await home.reload();
await home.getByRole('button', { name: 'Switch to light mode' }).waitFor();
const darkAfterReload = await isDark();
await home.getByRole('button', { name: 'Switch to light mode' }).click();
await home.reload();
await home.getByRole('button', { name: 'Switch to dark mode' }).waitFor();
check('the theme choice survives a reload', darkAfterReload && !(await isDark()));
await home.close();

// Recreate the partially swept edge that previously formed a sharp notch.
const curvePage = await browser.newPage({ viewport: { width: 1348, height: 796 } });
await curvePage.goto(`${BASE}/foodshed/planner`);
await curvePage.locator('[data-place]').focus();
await curvePage.keyboard.press('Enter');
const curve = curvePage.locator('[data-reveal][data-held]');
const curveBoard = await curve.boundingBox();
const { x: curveX, y: curveY } = await curvePage.locator('[data-boundary]').evaluate((node) =>
	new DOMPoint(720, 316).matrixTransform(node.getScreenCTM()).toJSON());
const curveRadius = Math.min(245, curveBoard.width * .29, curveBoard.height * .32) * .95;
await curvePage.mouse.move(curveX, curveY);
for (let sweep = 0; sweep < 3; sweep++) {
	for (let index = 0; index <= 42; index++) {
		const fraction = (sweep % 2 ? 42 - index : index) / 42;
		const angle = -.75 + 4.4 * fraction;
		await curvePage.mouse.move(curveX + curveRadius * Math.cos(angle), curveY + curveRadius * Math.sin(angle));
	}
}
await curvePage.waitForTimeout(360);
const turn = await curvePage.locator('[data-stage]').evaluate((node) => {
	const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	path.setAttribute('d', node.style.clipPath.split('"')[1]);
	const length = path.getTotalLength();
	return Math.max(...Array.from({ length: 360 }, (_, index) => {
		const at = index * length / 360;
		const a = path.getPointAtLength((at - 9 + length) % length);
		const b = path.getPointAtLength(at);
		const c = path.getPointAtLength((at + 9) % length);
		const incoming = Math.atan2(b.y - a.y, b.x - a.x);
		const outgoing = Math.atan2(c.y - b.y, c.x - b.x);
		return Math.abs(Math.atan2(Math.sin(outgoing - incoming), Math.cos(outgoing - incoming))) * 180 / Math.PI;
	}));
});
check('the partially revealed maize edge rounds the turn between swept and unswept areas', turn < 40, `${Math.round(turn)}°`);
await curvePage.close();

// Reproduce the reported gap with long dataset names and a vertical scrollbar.
const matrixPage = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const transportData = 'data:transport_networks_logistics';
const optimisation = 'method:mathematical_optimization';
await matrixPage.addInitScript(({ key, data, method }) => localStorage.setItem(key, JSON.stringify({
	format: 'fis-foodshed-plan', version: 3, elements: [], cards: [
		{ ref: method, items: [], links: [data] }, { ref: data, items: [], links: [] }
	]
})), { key: STORAGE_KEY, data: transportData, method: optimisation });
await matrixPage.goto(`${BASE}/foodshed/planner`);
await matrixPage.addStyleTag({ content: 'html { zoom: 1.25; } [data-dataset-matrix] { scrollbar-gutter: stable; }' });
await matrixPage.locator('[data-open="plan"]').click();
await matrixPage.locator('[data-plan-group="data"]').click();
await matrixPage.getByRole('button', { name: cardById.get(transportData).label, exact: true }).click();
const transportCard = matrixPage.getByRole('dialog', { name: cardById.get(transportData).label });
await transportCard.getByText('Datasets', { exact: true }).click();
const transportMatrix = transportCard.getByRole('table', { name: 'Dataset inputs by method' });
const alignedColumns = (expectedColumns) => transportMatrix.evaluate((table, columns) => {
	const scroll = table.parentElement;
	const headings = [...table.tHead.rows[0].cells];
	const rows = [...table.tBodies[0].rows];
	const aligned = () => headings.length === columns && rows.every((row) =>
		[...row.cells].every((cell, index) => {
			const head = headings[index].getBoundingClientRect();
			const body = cell.getBoundingClientRect();
			return Math.abs(head.left - body.left) < 1 && Math.abs(head.right - body.right) < 1;
		}));
	scroll.scrollLeft = 0;
	const datasetEdge = rows[0].cells[0].getBoundingClientRect().right;
	const planEdge = rows[0].cells[1].getBoundingClientRect().left;
	const beforeScroll = aligned() && Math.abs(datasetEdge - planEdge) < 1;
	scroll.scrollTop = scroll.scrollHeight;
	scroll.scrollLeft = scroll.scrollWidth;
	const result = beforeScroll && scroll.scrollTop > 0 && aligned() && (columns === 3 || scroll.scrollLeft > 0);
	scroll.scrollTop = scroll.scrollLeft = 0;
	return result;
}, expectedColumns);
check('Transport networks has no gap between Dataset input and Plan with Optimisation linked',
	await transportMatrix.getByRole('checkbox', { name: 'OpenStreetMap (OSM) for Optimisation', exact: true }).count() === 1 &&
	await alignedColumns(3));
const transportMethods = transportCard.getByRole('combobox', { name: 'Add method' });
for (let index = 0; index < 3; index++) await transportMethods.selectOption({ index: 1 });
check('Transport networks column edges stay aligned after adding methods and scrolling', await alignedColumns(6));
await matrixPage.close();

const shelfBounds = (tab) => tab.locator('.planner-board').evaluate((node) => {
	const bounds = (selector) => node.querySelector(selector).getBoundingClientRect();
	const shelf = bounds('[data-tray]');
	const stage = bounds('.stage-frame');
	return [shelf.height, shelf.top, stage.top, stage.height, bounds('.planner-dock').top];
});
const headerSpacing = (tab) => tab.getByRole('banner').evaluate((node) => {
	const bar = node.getBoundingClientRect();
	const mark = node.querySelector('a[aria-label$=", home"]').getBoundingClientRect();
	return [bar.height, Math.min(mark.top - bar.top, bar.bottom - mark.bottom)];
});

const shortWindow = await browser.newPage({ viewport: { width: 375, height: 500 }, reducedMotion: 'reduce' });
await shortWindow.goto(`${BASE}/foodshed/planner`);
const [mobileHeader, mobileLogoSpace] = await headerSpacing(shortWindow);
check('the phone header gives the logo more vertical space', mobileHeader >= 72 && mobileLogoSpace >= 14);
await shortWindow.locator('[data-skip]').click();
await shortWindow.locator('[data-open="library"]').click();
check('in a short window the Library has room for its controls and uses only the card scrollbar',
	await shortWindow.locator('[data-tray="library"]').evaluate(node => {
		const rail = node.querySelector('.library-scroll');
		return node.scrollHeight <= node.clientHeight && node.scrollWidth <= node.clientWidth &&
			rail.scrollWidth > rail.clientWidth && getComputedStyle(node).overflow === 'clip';
	}));
const libraryOnPhone = await shelfBounds(shortWindow);
await shortWindow.locator('[data-open="plan"]').click();
check('switching shelves leaves the map and controls in place in a short window',
	JSON.stringify(await shelfBounds(shortWindow)) === JSON.stringify(libraryOnPhone));
await shortWindow.close();

const crowded = await browser.newPage({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' });
await crowded.addInitScript(({ key, elements }) => localStorage.setItem(key, JSON.stringify({
	format: 'fis-foodshed-plan', version: 3, elements, cards: []
})), { key: STORAGE_KEY, elements: content.elements.map((element) => element.id) });
await crowded.goto(`${BASE}/foodshed/planner`);
const [desktopHeader, desktopLogoSpace] = await headerSpacing(crowded);
check('the taller desktop header gives the logo breathing room', desktopHeader === 80 && desktopLogoSpace >= 16);
await crowded.locator('[data-open="plan"]').click();
const components = crowded.getByRole('group', { name: 'Selected components' });
await components.hover();
const crowdedTop = await crowded.locator('main').evaluate((node) => node.scrollTop);
await crowded.mouse.wheel(0, 320);
await crowded.waitForFunction(() => document.querySelector('.plan-components').scrollLeft > 50);
check('Your plan components scroll over the trackpad without moving the page',
	await crowded.locator('main').evaluate((node) => node.scrollTop) === crowdedTop);
check('top file actions are icon-only with accessible names',
	await crowded.locator('.planner-tools button[title]').count() === 3 &&
	(await crowded.locator('.planner-tools button[title]').allTextContents()).every((label) => !label.trim()) &&
	!(await crowded.getByText('Saved in this browser', { exact: true }).count()));
const planOnDesktop = await shelfBounds(crowded);
await crowded.locator('[data-open="library"]').click();
check('switching shelves leaves the map and controls in place on desktop',
	JSON.stringify(await shelfBounds(crowded)) === JSON.stringify(planOnDesktop));
await crowded.close();
check('no page or console errors', errors.length === 0, errors.join(' | '));
for (const text of contentWarnings) console.log(`WARN  content text shown: "${text.slice(0, 90)}"`);

await browser.close();
console.log(`${passed} PASS, ${failed} FAIL`);
process.exit(failed ? 1 : 0);
