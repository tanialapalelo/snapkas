// The picture of the landing page. Runs last: every question on Home is answered first.
import { open, step } from './lib.mjs'
const { browser, page } = await open('phone')
await step('hero', async () => {
  for (let i = 0; i < 6; i++) { const yes = page.getByRole('button', { name: /^Yes/ }).first(); if (!(await yes.count())) break; await yes.click(); await page.waitForTimeout(500) }
  const no = page.getByRole('button', { name: 'No', exact: true }); if (await no.count()) await no.click()
  await page.setViewportSize({ width: 390, height: 760 }); await page.goto('/me'); await page.waitForTimeout(1000)
  await page.screenshot({ path: `${process.env.OUT}/app-home.png` })
})
await browser.close()
