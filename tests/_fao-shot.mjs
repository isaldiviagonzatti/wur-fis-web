import { chromium } from 'playwright';
const out = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('https://www.fao.org/interactive/2026/interconnected-agrifood-systems/en/', { waitUntil: 'networkidle', timeout: 90000 }).catch(e => console.log('goto', e.message));
await p.waitForTimeout(4000);
await p.screenshot({ path: `${out}/0.png` });
for (let i = 1; i <= 6; i++) { await p.mouse.wheel(0, 900); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${i}.png` }); }
console.log((await p.evaluate(() => document.body.innerText)).slice(0, 3000));
await b.close();
