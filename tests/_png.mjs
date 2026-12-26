/** Capture a populated plan as a PNG and inspect the wide map. */
import { chromium } from 'playwright';
const out = process.argv[2];
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const base = process.env.PLANNER_BASE ?? 'http://127.0.0.1:5186';
await page.goto(`${base}/foodshed/planner`, { waitUntil: 'networkidle' });
await page.locator('[data-skip]').click();
for (const id of ['production', 'consumption', 'distribution']) { await page.locator(`[data-stage] [data-part="${id}"] .tag .mark`).click(); await page.keyboard.press('Escape'); }
for (const id of ['availability', 'disturbances', 'adaptive', 'diversity', 'consumption_demand']) { await page.locator(`[data-stage] [data-part="${id}"] .disc`).click(); await page.keyboard.press('Escape'); }
await page.getByLabel('Plan name').fill('Tamale food plan');
await page.locator('[data-open="library"]').click();
await page.locator('[data-tray] [data-chip]').first().click(); await page.keyboard.press('Escape');
await page.locator('[data-open="plan"]').click();
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download picture/ }).click()]);
await dl.saveAs(`${out}/plan.png`);
await page.setViewportSize({ width: 1920, height: 1080 });
await page.locator('[data-open="plan"]').click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/wide.png` });
await b.close();
