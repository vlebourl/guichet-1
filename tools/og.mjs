// Draws public/og.png from the running game: node tools/og.mjs http://localhost:5173/
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
const b = await chromium.launch();
const g = await b.newPage({ viewport: { width: 560, height: 1000 }, deviceScaleFactor: 2, locale: 'fr-FR' });
await g.goto(process.argv[2]);
await g.waitForTimeout(1500);
await g.evaluate(() => {
  const { state: s, actions } = window.__g1;
  s.run.agents = 14;
  s.run.levels.guichet = 4;
  actions.touch();
});
await g.waitForTimeout(12000);
const shot = await g.locator('canvas').first().screenshot();
const font = (f) => `data:font/woff2;base64,${readFileSync(new URL(`../node_modules/@fontsource/${f}`, import.meta.url)).toString('base64')}`;
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.setContent(`<style>
@font-face{font-family:A;src:url(${font('archivo-narrow/files/archivo-narrow-latin-700-normal.woff2')})}
body{margin:0;width:1200px;height:630px;background:#F3EAD3;color:#1D1B1A;font-family:A;display:flex;overflow:hidden}
div{flex:0 0 560px;padding:70px 0 0 60px;box-sizing:border-box}h1{font-size:112px;line-height:1;margin:0}p{font-size:46px;line-height:1.15;margin:28px 0 0}
b{display:inline-block;margin-top:52px;background:#C8281E;color:#FCF6E8;font-size:44px;padding:20px 44px;letter-spacing:1px;transform:rotate(-3deg)}
img{height:630px;width:640px;object-fit:contain}</style>
<div><h1>GUICHET 1</h1><p>Construis la pire administration du monde.</p><b>TAMPONNER</b></div><img src="data:image/png;base64,${shot.toString('base64')}">`);
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: new URL('../public/og.png', import.meta.url).pathname });
await b.close();
