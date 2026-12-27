/** Check legacy collaboration retention, saved plans and touch linking on the planner board. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = (process.env.PLANNER_BASE ?? 'http://127.0.0.1:5183') + '/foodshed/planner';
const storageKey = 'fis-foodshed-planner:v3';
const browser = await chromium.launch();
const errors = [];

async function visit(options = {}) {
	const page = await browser.newPage({ acceptDownloads: true, ...options });
	page.on('pageerror', error => errors.push(error.message));
	await page.goto(url);
	await page.locator('[data-skip]').click();
	await page.locator('[data-open="plan"]').click();
	await page.locator('[data-legend]').waitFor();
	return page;
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const stored = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);

try {
	const page = await visit({ viewport: { width: 1280, height: 800 } });
	assert.equal(await page.getByText('Proposed collaborations').count(), 0);
	// Old plan files keep their collaborations even though the editor has been retired.
	const collaboration = { from: 'producers', to: 'retailers', action: 'Share harvest dates' };
	await page.locator('input[type="file"]').setInputFiles({
		name: 'legacy.json', mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify({
			format: 'fis-foodshed-plan', version: 3, title: 'Legacy', profile: {},
			elements: [], cards: [], collaborations: [collaboration]
		}))
	});
	await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.title === 'Legacy', storageKey);
	const file = page.waitForEvent('download');
	await button(page, 'Save plan file').click();
	assert.deepEqual(JSON.parse(await readFile(await (await file).path(), 'utf8')).collaborations, [collaboration]);

	const phone = await visit({
		viewport: { width: 390, height: 844 },
		isMobile: true,
		hasTouch: true
	});
	await phone.locator('[data-open="library"]').tap();
	await phone.locator('[data-tray] [data-chip]').first().tap();
	const indicator = await phone.locator('.world-pop h2').innerText();
	await phone.getByLabel('Link indicator to a part').selectOption('access');
	await phone.getByRole('dialog', { name: 'Access', exact: true }).waitFor();
	await button(phone, `Back to ${indicator}`).tap();
	await button(phone, 'Unlink from Access').waitFor();
	await phone.reload();
	await phone.locator('[data-open="plan"]').click();
	await phone.locator('[data-legend]').waitFor();
	assert.deepEqual((await stored(phone)).cards[0].targets, ['access']);
	assert.deepEqual(errors, []);
	console.log('Planner legacy collaboration retention, saved files and touch linking passed.');
} finally {
	await browser.close();
}
