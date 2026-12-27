/**
 * Screenshots of the landing page's ink blob for a design review: drifting, a
 * pinch from outside and from inside, a bounce and a series of frames.
 * `PLANNER_BASE=http://127.0.0.1:5173 node tests/contour-shots.mjs <out dir>`
 */
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const BASE = process.env.PLANNER_BASE ?? 'http://127.0.0.1:5173';
const out = process.argv[2] ?? '.';
const browser = await chromium.launch();

/** The points of the outer outline, in page pixels, and the hero's box. */
const read = (page) =>
	page.locator('.foodshed-contour__path').evaluate((node) => {
		const numbers = node.getAttribute('d').split('Z')[0].match(/-?\d+(\.\d+)?/g).map(Number);
		const hero = node.closest('.home-hero').getBoundingClientRect();
		const points = [];
		for (let i = 6; i + 1 < numbers.length; i += 6) {
			points.push({ x: hero.left + numbers[i], y: hero.top + numbers[i + 1] });
		}
		const centre = { x: 0, y: 0 };
		for (const point of points) {
			centre.x += point.x / points.length;
			centre.y += point.y / points.length;
		}
		return { points, centre, hero: hero.toJSON() };
	});

/** Distance from the centre to the outline in one direction. */
function edge({ points, centre }, angle) {
	let best = null;
	for (const point of points) {
		const turn = Math.atan2(point.y - centre.y, point.x - centre.x) - angle;
		const off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
		if (!best || off < best.off) {
			best = { off, distance: Math.hypot(point.x - centre.x, point.y - centre.y) };
		}
	}
	return best.distance;
}

/** Move the mouse along a straight line, at about the speed of a hand. */
async function glide(page, from, to, steps = 24) {
	for (let step = 0; step <= steps; step++) {
		await page.mouse.move(
			from.x + ((to.x - from.x) * step) / steps,
			from.y + ((to.y - from.y) * step) / steps
		);
		await page.waitForTimeout(16);
	}
}

const along = (centre, angle, distance) => ({
	x: centre.x + Math.cos(angle) * distance,
	y: centre.y + Math.sin(angle) * distance
});

/** Wait for the blob to drift well clear of the edges, so a pinch has room. */
async function clearOfWalls(page) {
	for (let i = 0; i < 80; i++) {
		const { centre, hero } = await read(page);
		if (centre.x > hero.x + 330 && centre.x < hero.x + hero.width - 330) return;
		await page.waitForTimeout(150);
	}
}

for (const theme of ['light', 'dark']) {
	const page = await browser.newPage({ viewport: { width: 1512, height: 860 } });
	page.on('pageerror', (error) => console.log('pageerror', error.message));
	await page.goto(BASE, { waitUntil: 'networkidle' });
	await page.evaluate((dark) => document.documentElement.classList.toggle('dark', dark), theme === 'dark');
	await page.locator('.foodshed-contour__path').waitFor();
	const shot = (name) => page.screenshot({ path: `${out}/${theme}-${name}.png` });
	await page.waitForTimeout(600);
	await shot('1-floating');

	await clearOfWalls(page);
	let shape = await read(page);
	await page.mouse.move(shape.hero.x + shape.hero.width - 5, shape.hero.y + 5);
	await shot('2-before-right');
	// The side it drifts towards, so the finger is not left behind.
	const earlier = await read(page);
	await page.waitForTimeout(120);
	shape = await read(page);
	const side = shape.centre.x > earlier.centre.x ? 0 : Math.PI;
	const rim = edge(shape, side);
	await glide(page, along(shape.centre, side, rim + 50), along(shape.centre, side, rim - 75));
	await page.waitForTimeout(150);
	await shot('3-mid-right');
	await page.mouse.move(2, 2);
	await page.waitForTimeout(1000);
	await shot('4-after-right');

	await page.waitForTimeout(5000);
	await clearOfWalls(page);
	shape = await read(page);
	await shot('5-before-inside');
	await page.mouse.move(shape.centre.x, shape.centre.y);
	await page.waitForTimeout(80);
	shape = await read(page);
	const away = shape.centre.y > shape.hero.y + shape.hero.height / 2 ? -0.5 : 0.5;
	await glide(page, shape.centre, along(shape.centre, away, edge(shape, away) + 45));
	await page.waitForTimeout(150);
	await shot('6-mid-inside');
	await page.mouse.move(2, 2);
	await page.waitForTimeout(1000);
	await shot('7-after-inside');

	for (let i = 0; i < 400; i++) {
		const { points, hero } = await read(page);
		const gap = Math.min(...points.map((p) =>
			Math.min(p.x - hero.x, hero.x + hero.width - p.x, p.y - hero.y, hero.y + hero.height - p.y)));
		if (gap < 7.5) break;
		await page.waitForTimeout(40);
	}
	await page.waitForTimeout(150);
	await shot('8-wall');

	const frames = [];
	for (let i = 0; i < 8; i++) {
		const path = `${out}/${theme}-frame-${i}.png`;
		const hero = await page.locator('.home-hero').boundingBox();
		await page.screenshot({ path, clip: hero });
		frames.push(path);
		await page.waitForTimeout(1500);
	}
	const images = await Promise.all(frames.map(async (path) => (await readFile(path)).toString('base64')));
	const sheet = await browser.newPage({ viewport: { width: 1512, height: 1200 } });
	await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#888">
		${images.map((data) => `<img style="width:100%" src="data:image/png;base64,${data}">`).join('')}</body>`);
	await sheet.screenshot({ path: `${out}/${theme}-9-sheet.png`, fullPage: true });
	await sheet.close();
	await page.close();
}
await browser.close();
