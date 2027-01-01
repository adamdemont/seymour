// Draws the logo's PNGs for build.py: a list of { svg, size, out } on standard input.
import { readFileSync } from 'node:fs';
import { launch } from '../../security/browser.js';

const jobs = JSON.parse(readFileSync(0, 'utf8'));
const browser = await launch();
try {
  const page = await browser.newPage();
  for (const { svg, size, out } of jobs) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0;background:transparent"><img style="display:block;width:${size}px;height:${size}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body>`);
    await page.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth > 0);
    await page.screenshot({ path: out, omitBackground: true });
  }
} finally {
  await browser.close();
}
