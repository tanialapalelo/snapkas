import { chromium } from '@playwright/test'
export const pictures = '../api/internal/samples/pictures/'
export const sizes = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1440, height: 900 } }
export async function open(size, extra = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ baseURL: 'http://localhost:5174', viewport: sizes[size], deviceScaleFactor: size === 'phone' ? 2 : 1, hasTouch: size !== 'desktop', timezoneId: 'Asia/Jakarta', ...extra })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`CONSOLE ${size}: ${m.text()} ${m.location().url}`))
  page.on('pageerror', (e) => console.log(`PAGEERROR ${size}: ${e.message}`))
  await page.goto('/login')
  await page.getByLabel('Email').fill('demo@snapkas.local')
  await page.getByLabel('Password').fill('just a demo')
  await page.getByRole('button', { name: 'Log in' }).click()
  await page.waitForURL(/\/me$/)
  await page.getByRole('region', { name: 'This week' }).waitFor()
  return { browser, page, shot: async (name, fullPage = false) => {
    await page.waitForTimeout(400)
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (over > 0) console.log(`OVERFLOW ${name}-${size}: ${over}px`)
    await page.screenshot({ path: `${process.env.OUT}/${name}-${size}.png`, fullPage })
  } }
}
export async function step(name, work) {
  const t = Date.now()
  try { await work(); console.log(`OK   ${name} (${Date.now() - t} ms)`) } catch (e) { console.log(`FAIL ${name}: ${String(e.message).split('\n').slice(0, 6).join(' | ')}`) }
}
