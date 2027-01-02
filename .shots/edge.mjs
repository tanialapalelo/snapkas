// Long names, large numbers, narrow phone, keyboard, last and first day.
import { open, step } from './lib.mjs'
{
  const { browser, page, shot } = await open('phone', { viewport: { width: 320, height: 640 } })
  const categories = await (await page.request.get('/api/categories')).json(); const id = (n) => categories.find((c) => c.name === n).id
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
  const put = async (n, e) => { const a = await page.request.post('/api/transactions', { data: { id: `00000000-0000-4000-8000-0000000000f${n}`, date: today, source: 'Bank Central Asia Tabungan Bersama', ...e } }); if (!a.ok()) console.log('REFUSED', await a.text()) }
  await step('320 wide, long and large', async () => {
    await put(1, { type: 'expense', amount: 123456789, merchant: 'Rumah Makan Padang Sederhana Rasa Sayange Cabang Kebayoran Lama Selatan Raya Nomor Dua', categoryId: id('Food & drink') })
    await page.goto('/me'); await page.waitForTimeout(800); await shot('edge-home', true)
    for (const [name, path] of [['activity', '/me/activity'], ['report', '/me/report'], ['goals', '/me/goals'], ['settings', '/me/settings'], ['add', '/me/add']]) { await page.goto(path); await page.waitForTimeout(700); await shot(`edge-${name}`, true) }
    await page.request.delete('/api/transactions/00000000-0000-4000-8000-0000000000f1')
  })
  await browser.close()
}
{
  const { browser, page, shot } = await open('desktop', { viewport: { width: 1024, height: 700 } })
  await step('1024 by 700', async () => {
    for (const [name, path] of [['home', '/me'], ['activity', '/me/activity'], ['report', '/me/report'], ['add', '/me/add']]) { await page.goto(path); await page.waitForTimeout(700); await shot(`small-${name}`) }
  })
  await step('keyboard: Tab reaches every part of Home', async () => {
    await page.goto('/me'); await page.waitForTimeout(700); const seen = []
    for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => { const e = document.activeElement; const o = getComputedStyle(e); return `${(e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 18)}${o.outlineStyle === 'none' ? ' NO RING' : ''}` })) }
    console.log('TAB', seen.join(' > ')); await shot('small-focus')
  })
  await browser.close()
}
for (const now of ['2027-01-31T23:58:00+07:00', '2027-02-01T00:02:00+07:00']) {
  const { browser, page, shot } = await open('phone')
  await step(`around the end of a month ${now}`, async () => {
    await page.clock.setFixedTime(new Date(now)); await page.goto('/me'); await page.getByRole('region', { name: 'Summary' }).waitFor(); await page.waitForTimeout(700)
    console.log('SUMMARY', now, (await page.getByRole('region', { name: 'Summary' }).innerText()).replace(/\s+/g, ' ')); await shot(`end-${now.slice(5, 10)}`)
    await page.goto('/me/report'); await page.waitForTimeout(700); await shot(`end-report-${now.slice(5, 10)}`)
  })
  await browser.close()
}
