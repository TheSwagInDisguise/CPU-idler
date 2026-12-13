// Renders public/icon.svg into the PNG sources @capacitor/assets expects.
// Usage: node scripts/render-assets.cjs   (requires Playwright + Chromium)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'public/icon.svg'), 'utf8');
const fg = svg.replace(/<rect width="1024" height="1024" fill="url\(#bg\)"\/>/, '');
const bg = '#070b16';

const jobs = [
  ['icon-only.png', 1024, 1024, `<div style="width:1024px;height:1024px">${svg}</div>`],
  ['icon-foreground.png', 1024, 1024, `<div style="width:1024px;height:1024px;display:grid;place-items:center"><div style="width:700px;height:700px">${fg}</div></div>`, true],
  ['icon-background.png', 1024, 1024, `<div style="width:1024px;height:1024px;background:radial-gradient(circle at 50% 40%,#14224a,${bg} 75%)"></div>`],
  ['splash.png', 2732, 2732, `<div style="width:2732px;height:2732px;background:${bg};display:grid;place-items:center"><div style="width:700px;height:700px">${fg}</div></div>`],
  ['splash-dark.png', 2732, 2732, `<div style="width:2732px;height:2732px;background:${bg};display:grid;place-items:center"><div style="width:700px;height:700px">${fg}</div></div>`],
];

(async () => {
  const browser = await chromium.launch();
  for (const [name, w, h, body, transparent] of jobs) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(`<html><body style="margin:0;background:transparent">${body.replace('<svg ', '<svg width="100%" height="100%" ')}</body></html>`);
    await page.screenshot({ path: path.join(root, 'assets', name), omitBackground: !!transparent });
    await page.close();
    console.log('wrote', name);
  }
  await browser.close();
})();
