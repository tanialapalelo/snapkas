// Takes a picture of every page in apps/api/internal/samples/pages, at the size
// the app sends: the longest side is what resizeImage allows. Run `make samples`.
import { readdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const LONGEST_SIDE = 1600
const QUALITY = 85
const samples = new URL('../../api/internal/samples/', import.meta.url)

const browser = await chromium.launch()
try {
  for (const file of (await readdir(new URL('pages/', samples))).filter((name) => name.endsWith('.html')).sort()) {
    const url = new URL(`pages/${file}`, samples).href
    const probe = await browser.newPage()
    await probe.goto(url)
    const [width, height] = (await probe.locator('body').getAttribute('data-size')).split('x').map(Number)
    await probe.close()

    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: LONGEST_SIDE / Math.max(width, height) })
    await page.goto(url)
    const picture = file.replace('.html', '.jpg')
    await page.screenshot({ path: new URL(`pictures/${picture}`, samples).pathname, type: 'jpeg', quality: QUALITY })
    await page.close()
    console.log(picture)
  }
} finally {
  await browser.close()
}
