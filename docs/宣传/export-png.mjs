/**
 * 将 6 页小红书竖版 HTML 导出为 1080×1440 PNG
 * 用法：node docs/宣传/export-png.mjs
 */
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const slidesDir = path.join(__dirname, 'slides');
const outDir = __dirname;

const pages = [
  { file: '01-intro.html', out: '01-介绍.png' },
  { file: '02-pain.html', out: '02-痛点.png' },
  { file: '03-arch.html', out: '03-架构.png' },
  { file: '04-meta.html', out: '04-进化.png' },
  { file: '05-compare.html', out: '05-对比.png' },
  { file: '06-close.html', out: '06-总结.png' },
];

const W = 1080;
const H = 1440;

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 2, // 2x 更清晰
  });

  for (const p of pages) {
    const htmlPath = path.join(slidesDir, p.file);
    const url = pathToFileURL(htmlPath).href;
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    // 等 Google Fonts
    await page.waitForTimeout(1200);
    await page.evaluate(async () => {
      if (document.fonts?.ready) await document.fonts.ready;
    });
    const outPath = path.join(outDir, p.out);
    await page.screenshot({
      path: outPath,
      type: 'png',
      clip: { x: 0, y: 0, width: W, height: H },
    });
    console.log('OK', p.out, fs.statSync(outPath).size, 'bytes');
    await page.close();
  }

  await browser.close();
  console.log('Done →', outDir);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
