// Génère les icônes PNG à partir du logo (navigateur headless)
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
import { mkdirSync } from 'node:fs';
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" rx="${pad ? 0 : 230}" fill="#1E2A4A"/>
<text x="${pad ? 470 : 470}" y="600" text-anchor="middle" font-family="Nunito,Arial Rounded MT Bold,Arial,sans-serif" font-weight="800" font-size="${pad ? 270 : 340}" letter-spacing="-6" fill="#fff"><tspan fill="#E8303F">R</tspan>SH</text>
<circle cx="${pad ? 745 : 830}" cy="${pad ? 590 : 590}" r="${pad ? 26 : 34}" fill="#E8303F"/></svg>`;
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('about:blank');
await p.addStyleTag({ url: 'https://fonts.googleapis.com/css2?family=Nunito:wght@800&display=block' }).catch(() => {});
mkdirSync('public/icons', { recursive: true });
async function shot(file, size, pad) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<html><head><link href="https://fonts.googleapis.com/css2?family=Nunito:wght@800&display=block" rel="stylesheet"></head><body style="margin:0;background:transparent">${svg(pad).replace('<svg', `<svg width="${size}" height="${size}"`)}</body></html>`);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: file, omitBackground: true });
}
await shot('public/icons/icon-192.png', 192); await shot('public/icons/icon-512.png', 512);
await shot('public/icons/maskable-512.png', 512, true); await shot('public/icons/apple-touch-icon.png', 180, true);
await shot('assets/icon-only.png', 1024, true); await shot('assets/icon-foreground.png', 1024, true);
await p.setViewportSize({ width: 1024, height: 1024 }); await p.setContent('<body style="margin:0;background:#1E2A4A"></body>'); await p.screenshot({ path: 'assets/icon-background.png' });
await p.setViewportSize({ width: 2732, height: 2732 });
await p.setContent(`<html><head><link href="https://fonts.googleapis.com/css2?family=Nunito:wght@800&display=block" rel="stylesheet"></head><body style="margin:0;background:#1E2A4A;display:grid;place-items:center;height:100vh">${svg(true).replace('<svg', '<svg width="700" height="700"')}</body></html>`);
await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
await p.screenshot({ path: 'assets/splash.png' }); await p.screenshot({ path: 'assets/splash-dark.png' });
await b.close(); console.log('icons ok');
