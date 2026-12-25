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
const picture = stage.locator('svg[data-spotlight]');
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
const spotlight = () => picture.getAttribute('data-spotlight');
const goStep = (label) =>
	steps.getByRole('button', { name: new RegExp(`^${label}( \\d+)?$`) }).click();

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
check('first visit starts on Food system', (await spotlight()) === 'activities', await spotlight());
check('plan name is empty', (await title.inputValue()) === '');
const fit = await page.evaluate(() => [
	document.querySelector('.planner-board').offsetHeight,
	document.querySelector('main').clientHeight
]);
check('the board fits a 1440x900 window', fit[0] <= fit[1], `${fit[0]} of ${fit[1]} px`);
check(
	'no Fits your plan before anything is chosen',
	!(await tray.innerText()).includes('Fits your plan')
);
await wording('first screen');

// Picking a part
await clickPart('production');
await popover.waitFor();
check('clicking a part adds it', await pressed(part('production')));
check(
	'and opens its popover',
	(await popover.getAttribute('aria-label')) === 'Production' &&
		(await popover.getAttribute('role')) === 'dialog'
);
const measure = popover.locator('[data-measure]');
const measureCount = await measure.count();
check('indicators suggested for the part', measureCount > 0 && measureCount <= 4, `${measureCount}`);
const first = await measure.first().getAttribute('data-measure');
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
await goStep('Indicators');
check('Indicators brings the whole picture forward', (await spotlight()) === 'all');
check(
	'suggestions fit the plan',
	(await tray.locator('[data-group="indicator"]').innerText()).includes('Fits your plan')
);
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
await popover.getByRole('button', { name: 'Remove from plan' }).click();
await page.waitForTimeout(600);
const afterRemoval = await storedCard(dragged);
check(
	'removing a part from its popover drops its links, not the card',
	!(await pressed(part('access'))) && afterRemoval && afterRemoval.targets.length === 0
);

// Card popover: unlink and remove
await chip(dragged).click();
await popover.getByRole('button', { name: 'Remove from plan' }).click();
check('Remove from plan drops a card', !(await storedCard(dragged)));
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

// Steps
for (const [label, expected] of [
	['Outcomes', 'outcomes'],
	['Change and risk', 'drivers shocks resilience'],
	['Methods and data', 'all'],
	['Food system', 'activities']
]) {
	await goStep(label);
	check(`step "${label}" sets the spotlight`, (await spotlight()) === expected, await spotlight());
	await wording(label);
}
await page.getByRole('button', { name: 'Next', exact: true }).click();
check('Next moves on', (await spotlight()) === 'outcomes');
await page.getByRole('button', { name: 'Back', exact: true }).click();
check('Back moves back', (await spotlight()) === 'activities');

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
await legend.waitFor({ timeout: 90000 });
check('a restored plan opens on Your plan', (await spotlight()) === 'all');
check('after reload: plan name', (await title.inputValue()) === NAME);
check('after reload: same plan', JSON.stringify(await stored()) === JSON.stringify(saved));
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
	'tokens not in the plan are left out',
	(await part('social').count()) === 0 && (await part('availability').count()) === 1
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
	(await title.inputValue()) === '' && (await spotlight()) === 'activities'
);
await page.locator('input[type="file"]').setInputFiles(file.target);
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

// A phone: the page does not scroll sideways, the picture does, and touch works.
const phone = await browser.newContext({
	viewport: { width: 390, height: 844 },
	hasTouch: true,
	isMobile: true
});
const small = await phone.newPage();
small.on('pageerror', (error) => errors.push(`phone page: ${error.message}`));
await small.goto(`${BASE}/foodshed/planner`);
await small.locator('[data-part="production"]').waitFor({ timeout: 90000 });
const widths = await small.evaluate(() => {
	const main = document.querySelector('main');
	const scroller = document.querySelector('[data-stage] > div');
	return [main.scrollWidth, main.clientWidth, scroller.scrollWidth, scroller.clientWidth];
});
check(
	'phone: only the picture scrolls sideways',
	widths[0] <= widths[1] && widths[2] >= 860 && widths[3] < 400,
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

check('no page or console errors', errors.length === 0, errors.join(' | '));
for (const text of contentWarnings) console.log(`WARN  content text shown: "${text.slice(0, 90)}"`);

await browser.close();
console.log(`${passed} PASS, ${failed} FAIL`);
process.exit(failed ? 1 : 0);
