// Every screen in the three sizes.
import { open, step, pictures } from './lib.mjs'
for (const size of (process.env.SIZES ?? 'phone,tablet,desktop').split(',')) {
  const { browser, page, shot } = await open(size)
  const go = async (path) => { await page.goto(path); await page.waitForTimeout(700) }
  await step(`${size} home`, async () => { await shot('home', true) })
  await step(`${size} home, due answered`, async () => {
    const other = page.getByRole('button', { name: 'Other amount' }).first()
    if (await other.count()) { await other.click(); await shot('home-other', true) }
  })
  await step(`${size} add`, async () => { await go('/me/add'); await shot('add', true) })
  await step(`${size} add typed`, async () => { await page.getByLabel('Type it in one line').fill('sate ayam 35rb gopay'); await page.waitForTimeout(300); await shot('add-typed', true) })
  await step(`${size} all fields`, async () => { await page.getByRole('button', { name: 'All fields' }).click(); await shot('add-fields', true) })
  await step(`${size} check`, async () => { await go('/me/add'); await page.getByLabel('Add from photos').setInputFiles([pictures + 'bca-mutasi.jpg']); await page.getByRole('button', { name: /^(Save \d+|Done)$/ }).waitFor(); await page.waitForTimeout(900); await shot('check'); await shot('check-full', true) })
  await step(`${size} check two`, async () => { await go('/me/add'); await page.getByLabel('Add from photos').setInputFiles([pictures + 'gopay-history.jpg', pictures + 'no-payment.jpg']); await page.getByRole('alert').waitFor(); await page.waitForTimeout(900); await shot('check-two', true) })
  await step(`${size} activity`, async () => { await go('/me/activity?month=2026-12'); await page.locator('button.entry').first().click(); await shot('activity') })
  await step(`${size} goals`, async () => { await go('/me/goals'); await shot('goals', true) })
  await step(`${size} goal sheet`, async () => { await page.getByRole('button', { name: 'Add money' }).click(); await shot('goal-sheet'); await page.keyboard.press('Escape') })
  await step(`${size} report`, async () => { await go('/me/report'); await shot('report-now', true); await page.getByRole('button', { name: 'Previous month' }).click(); await page.waitForTimeout(700); await page.getByRole('button', { name: /^Thu 10 Dec/ }).click(); await shot('report', true) })
  await step(`${size} report year and week`, async () => { await page.getByRole('button', { name: 'year', exact: true }).click(); await page.waitForTimeout(700); await shot('report-year', true); await page.getByRole('button', { name: 'week', exact: true }).click(); await page.waitForTimeout(700); await shot('report-week', true) })
  await step(`${size} settings`, async () => { await go('/me/settings'); await shot('settings', true); await page.getByRole('button', { name: 'Change Food & drink' }).click(); await shot('category') })
  await step(`${size} visitor`, async () => { await page.context().clearCookies(); await go('/'); await shot('landing', true); await go('/login'); await shot('login') })
  await browser.close()
}
