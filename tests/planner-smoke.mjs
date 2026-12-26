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

// First visit
await page.goto(`${BASE}/foodshed/planner`);
await part('production').waitFor({ timeout: 90000 });
await page.waitForTimeout(500);
const opening = page.locator('[data-reveal]');
check('first visit hides map interactions', await opening.isVisible() && await stage.evaluate(node => node.inert));
check('no step navigation', (await steps.count()) === 0);
const region = await opening.boundingBox();
const x = region.width / 2, y = region.y + region.height / 2;
await page.mouse.move(x, y);
await page.waitForTimeout(200);
check('the circle alone cannot start the reveal', !await opening.evaluate(node => node.hasAttribute('data-held')));
const grabSeed = async () => {
	const seed = await page.locator('[data-place]').boundingBox();
	await page.mouse.move(seed.x + seed.width / 2, seed.y + seed.height / 2);
	await page.mouse.down();
};
await grabSeed();
await page.mouse.move(x - 160, y - 100, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(400);
check('dropping outside keeps the map hidden', !await opening.evaluate(node => node.hasAttribute('data-held')));
const parked = await page.locator('[data-place]').boundingBox();
check('the grain stays where it was dropped',
	Math.abs(parked.x + parked.width / 2 - (x - 160)) < 2 &&
	Math.abs(parked.y + parked.height / 2 - (y - 100)) < 2);
await grabSeed();
await page.mouse.move(x, y, { steps: 15 });
await page.mouse.up();
await page.mouse.move(x + 95, y - 25, { steps: 10 });
await page.waitForTimeout(360);
check('after placement, hover partially uncovers the map', await stage.evaluate(node =>
	node.style.clipPath.startsWith('path(') && +node.style.opacity > .5));
const bounds = () => stage.evaluate(node => {
	const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	outline.setAttribute('d', node.style.clipPath.split('"')[1]);
	const length = outline.getTotalLength();
	const xs = Array.from({ length: 60 }, (_, i) => outline.getPointAtLength(i * length / 60).x);
	return { left: Math.min(...xs), right: Math.max(...xs) };
});
const pushed = await bounds();
check('the edge opens further in the direction of travel', pushed.right - x > x - pushed.left + 30);
await page.mouse.move(x, y, { steps: 8 });
await page.waitForTimeout(500);
const relaxed = await bounds();
check('the edge relaxes when the grain comes back', relaxed.right < pushed.right - 20);
await page.mouse.move(x + 300, y - 80, { steps: 12 });
check('one short sweep leaves room to play', await opening.isVisible());
await page.mouse.move(x - 180, y + 100, { steps: 12 });
await page.waitForTimeout(1050);
check('a return sweep still leaves the grain in play', await opening.isVisible());
await page.mouse.move(x + 170, y + 140, { steps: 12 });
await opening.waitFor({ state: 'detached' });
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
await panel('library');
check('plan name is empty', (await title.inputValue()) === '');
const fit = await page.evaluate(() => [
	document.querySelector('.planner-board').offsetHeight,
	document.querySelector('main').clientHeight
]);
check('the board fits a 1440x900 window', fit[0] <= fit[1], `${fit[0]} of ${fit[1]} px`);
check(
	'no Related to your choices before anything is chosen',
	!(await tray.innerText()).includes('Related to your choices')
);
await wording('first screen');
await panel('library');

// Picking a part
await clickPart('production');
await popover.waitFor();
check('clicking a part adds it', await pressed(part('production')));
check(
	'and opens its popover',
	(await popover.getAttribute('aria-label')) === 'Production' &&
		(await popover.getAttribute('role')) === 'dialog'
);
check('expanded reading panel has room for larger type', await popover.evaluate(node =>
	node.clientWidth > 420 && parseFloat(getComputedStyle(node).fontSize) >= 18));
const measure = popover.locator('[data-measure]');
const measureCount = await measure.count();
check('indicators suggested for the part', measureCount > 0 && measureCount <= 4, `${measureCount}`);
const suggested = await measure.evaluateAll(nodes => nodes.map(node => node.dataset.measure));
const first = suggested[0];
await popover.locator('summary').click();
await wording('part popover');
await measure.first().click();
check('suggested indicator turns chosen', await pressed(measure.first()));
check(
	'it is linked to the part in the stored plan',
	(await storedCard(first))?.targets.join() === 'production'
);
check(
	'the part carries a badge',
	(await part('production').locator('.badge text').textContent()) === '1'
);
check('the indicator count contrasts with the badge', await part('production').locator('.badge').evaluate(node =>
	getComputedStyle(node.querySelector('circle')).fill !== getComputedStyle(node.querySelector('text')).fill));
await measure.first().click();
const unlinked = await storedCard(first);
check('clicking again unlinks, keeping the card', unlinked && unlinked.targets.length === 0);
await measure.first().click();
await escape();
check(
	'Escape closes the popover and returns focus to the part',
	(await page.evaluate(() => document.activeElement?.getAttribute('data-part'))) === 'production'
);

// Tray chips and the card popover
await panel('library');
const offered = await tray.locator('[data-group="indicator"] [data-chip]:not([data-chosen])')
	.evaluateAll(nodes => nodes.map(node => node.dataset.chip));
check('related indicators appear without the extra label',
	offered.length > 0 && offered[0] === suggested[1] &&
	!(await tray.innerText()).includes('Related to your choices'));
for (const kind of ['indicator', 'method', 'data']) {
	check('the library keeps the total for ' + kind,
		await tray.locator(`[data-all="${kind}"]`).innerText() === 'All ' + cardsOfKind(kind));
}
const chip = (ref) => tray.locator(`[data-chip="${ref}"]`);
const ref = 'indicator:self_sufficiency_ratio';
if (!(await chip(ref).count())) {
	await tray.locator('[data-all="indicator"]').click();
	await popover.locator(`[data-chip="${ref}"]`).click();
} else {
	await chip(ref).click();
}
await popover.waitFor();
await page.waitForTimeout(300);
check(
	'clicking a chip adds the card and opens its popover',
	(await popover.getAttribute('aria-label')) === cardById.get(ref).label &&
		(await chip(ref).getAttribute('data-chosen')) === ''
);
const example = cardById.get(ref).items[0].name;
await popover.locator('[data-examples] input[type="checkbox"]').first().check();
check('a ticked example is stored', (await storedCard(ref))?.items.join() === example, example);
check('the chip shows how many are ticked', (await chip(ref).innerText()).includes('1'));
await popover.getByLabel('Your note').fill(NOTE);
const companion = popover.locator('[data-companion^="method:"]').first();
const method = await companion.getAttribute('data-companion');
await companion.click();
check('a companion card is added', Boolean(await storedCard(method)), method);
await wording('card popover');
await chip(ref).click();
await popover.waitFor();
check(
	'clicking a chosen chip keeps it',
	Boolean(await storedCard(ref)) && (await popover.count()) === 1
);
await escape();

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
await dragTo(chip(ref), title);
check('dropping outside the picture does nothing', JSON.stringify(await stored()) === before);
await dragTo(chip(ref), part('production').locator('.tag .mark'));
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
await tray.locator('[data-all="indicator"]').click();
await popover.waitFor();
check(
	'All lists every indicator, the catch-all last',
	(await popover.locator('[data-chip]').count()) === cardsOfKind('indicator') &&
		(await popover.locator('[data-chip]').last().getAttribute('data-chip')) === 'indicator:other'
);
await wording('all indicators');
const dragged = 'indicator:transport_distance';
await dragTo(popover.locator(`[data-chip="${dragged}"]`), part('access').locator('.disc'));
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
await popover.getByRole('button', { name: 'Unlink from Production' }).click();
check('a link can be removed in the popover', (await storedCard(ref))?.targets.join() === 'availability');
await escape();

// Keyboard
await part('environmental').focus();
await page.keyboard.press('Enter');
await popover.waitFor();
check('Enter on a part adds it and opens the popover', await pressed(part('environmental')));
await escape();

// Selected markers keep their state without permanent labels.
for (const [id, marker, label] of [
	['production', '.mark', '.tag > text'],
	['environmental', '.disc', 'text.label']
]) {
	const name = part(id).locator(label).first();
	await part(id).locator(marker).hover();
	check(id + ' shows an unoutlined name on hover', await name.evaluate(node =>
		getComputedStyle(node).opacity === '1' && getComputedStyle(node).stroke === 'none'));
	await page.mouse.move(50, 230);
	check(id + ' hides its name and stays selected', await pressed(part(id)) &&
		await name.evaluate(node => getComputedStyle(node).opacity === '0'));
}

// Map key
await panel('parts');
check('every part is accessible from the map key', await tray.locator('[data-pick]').count() === content.elements.length);
await wording('map key');
await tray.locator('[data-pick="stability"]').click();
await popover.waitFor();
check('the key and the map edit the same selection', await pressed(part('stability')));
await escape();
await panel('parts');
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
const rows = legend.locator('[data-row]');
check(
	'Your plan has one legend row per card',
	(await rows.count()) === saved.cards.length,
	`${await rows.count()} rows`
);
const row = await legend.locator(`[data-row="${ref}"]`).innerText();
check(
	'the row shows label, part, example and note',
	row.includes(cardById.get(ref).label) &&
		row.includes('Availability') &&
		row.includes(example) &&
		row.includes(NOTE)
);
check(
	'unselected tokens stay available for editing',
	!(await pressed(part('social'))) && await pressed(part('availability'))
);
await wording('Your plan');

// Downloads
const csv = await download('Download table (CSV)');
const table = (await readFile(csv.target, 'utf8')).trim().split('\r\n');
check('CSV has a Measures column', table[0].includes('Measures'), table[0].slice(1));
check(
	'CSV has one row per element and card',
	table.length === 1 + saved.elements.length + saved.cards.length,
	`${table.length - 1} rows`
);
check(
	'CSV holds the link and the quoted note',
	table.some((line) => line.includes('Availability') && line.includes('"Start with maize, ""then"" rice"'))
);
const file = await download('Save plan file', legend);
const planFile = JSON.parse(await readFile(file.target, 'utf8'));
check('plan file downloads', planFile.version === 3 && file.size > 100, `${file.size} bytes`);
const png = await download('Download picture (PNG)');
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
	['title', 'profile', 'elements', 'cards'].every(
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
		(await legend.innerText()).includes(cardById.get(ref).label)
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
await swipe('touchStart', mobileSeed.y + mobileSeed.height / 2, mobileSeed.x + mobileSeed.width / 2);
for (let i = 1; i <= 4; i++) await swipe('touchMove', 270 + i * 17, 100 + i * 9.5);
await swipe('touchEnd');
await small.waitForTimeout(300);
const resting = await small.locator('[data-place]').boundingBox();
check('phone: lifting a finger leaves the grain in place', Math.abs(resting.y + resting.height / 2 - 338) < 2);
await swipe('touchStart', 338, 138);
for (let i = 5; i <= 10; i++) await swipe('touchMove', 270 + i * 17, 100 + i * 9.5);
for (let y = 425; y >= 270; y -= 15) await swipe('touchMove', y);
for (let y = 285; y <= 550; y += 15) await swipe('touchMove', y);
for (let y = 535; y >= 375; y -= 15) await swipe('touchMove', y);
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
const box = await small.locator('.world-pop').boundingBox();
check(
	'phone: the popover stays on screen',
	box.x >= 0 && box.x + box.width <= 390,
	`x ${Math.round(box.x)}, width ${Math.round(box.width)}`
);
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

check('no page or console errors', errors.length === 0, errors.join(' | '));
for (const text of contentWarnings) console.log(`WARN  content text shown: "${text.slice(0, 90)}"`);

await browser.close();
console.log(`${passed} PASS, ${failed} FAIL`);
process.exit(failed ? 1 : 0);
