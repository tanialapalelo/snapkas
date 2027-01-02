import { open, step } from './lib.mjs'
for (const size of ['phone', 'tablet', 'desktop']) {
  const { browser, page, shot } = await open(size)
  await step(`${size} home, five quiet days`, async () => { await page.getByRole('region', { name: 'Catch up' }).waitFor(); await page.getByRole('region', { name: 'This week' }).waitFor(); await shot('home', true) })
  await step(`${size} settings`, async () => { await page.goto('/me/settings'); await page.getByRole('button', { name: 'Change Bills' }).waitFor(); await shot('settings', true) })
  await step(`${size} category`, async () => { await page.getByRole('button', { name: 'Change Food & drink' }).click(); await shot('category', true); await page.keyboard.press('Escape') })
  if (size === 'phone') {
    await step('limit', async () => { await page.getByRole('button', { name: 'Change Food & drink' }).click(); await page.getByLabel(/Limit for a month/).pressSequentially('1500000'); await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.getByText(/1.500.000 a month/).waitFor() })
    await step('order', async () => { await page.getByRole('button', { name: 'Move Transport up' }).click(); await page.waitForTimeout(500) })
    await step('new one', async () => { await page.getByRole('button', { name: 'Add one' }).first().click(); await page.getByLabel('Name', { exact: true }).fill('Kesehatan dan segala yang lain-lain ya'); await page.getByRole('button', { name: '💊' }).click(); await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.getByRole('dialog').waitFor({ state: 'detached' }); await shot('settings-changed', true) })
  }
  await step(`${size} report`, async () => { await page.goto('/me/report'); await page.getByText('By category').waitFor(); await shot('report', true) })
  await step(`${size} activity`, async () => { await page.goto('/me/activity'); await page.waitForTimeout(500); await shot('activity') })
  await browser.close()
}
