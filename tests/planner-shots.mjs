/**
 * Screenshots of the planner in its main states, for a design review.
 * `PLANNER_BASE=http://127.0.0.1:5186 node tests/planner-shots.mjs <out dir>`
 */
import { chromium } from 'playwright';

const BASE = process.env.PLANNER_BASE ?? 'http://127.0.0.1:5183';
const out = process.argv[2] ?? '.';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${BASE}/foodshed/planner`, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const part = (id, inner) => page.locator(`[data-stage] [data-part="${id}"] ${inner}`);
const step = (name) => page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name }).click();

await shot('1-first');
for (const id of ['production', 'distribution', 'consumption']) {
	await part(id, '.tag .mark').click();
	await page.keyboard.press('Escape');
}
await part('retailing_marketing', '.tag .mark').click();
await page.waitForTimeout(400);
await shot('2-part');
await page.keyboard.press('Escape');
await step(/Outcomes/);
for (const id of ['availability', 'access']) {
	await part(id, '.disc').click();
	await page.waitForTimeout(300);
}
await shot('3-outcome');
await page.keyboard.press('Escape');
await step(/Change and risk/);
for (const id of ['disturbances', 'consumption_demand', 'absorptive', 'diversity']) {
	await part(id, '.disc').click();
	await page.keyboard.press('Escape');
}
await part('adaptive', '.disc').hover();
await page.waitForTimeout(300);
await shot('4-risks');
await step(/Indicators/);
await page.locator('[data-tray] [data-chip]').first().click();
await page.waitForTimeout(400);
await shot('5-indicator');
await page.keyboard.press('Escape');
await step(/Methods and data/);
await shot('6-tools');
await step(/Your plan/);
await page.waitForTimeout(400);
await shot('7-plan');
await page.setViewportSize({ width: 1280, height: 720 });
await step(/Food system/);
await shot('8-laptop');
await browser.close();
