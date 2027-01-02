import { chromium } from '@playwright/test'
const browser = await chromium.launch()
for (const name of ['a-home', 'a-check', 'b-home', 'b-check'])
  for (const [size, viewport, scale] of [['phone', { width: 390, height: 844 }, 2], ['desktop', { width: 1440, height: 900 }, 1]]) {
    if (size === 'desktop' && name.endsWith('check')) continue
    const page = await (await browser.newContext({ viewport, deviceScaleFactor: scale })).newPage()
    page.on('pageerror', (e) => console.log('PAGEERROR', name, e.message))
    await page.goto(`http://localhost:5174/mock-${name}.html`)
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${process.env.OUT}/mock-${name}-${size}.png` })
  }
await browser.close()
