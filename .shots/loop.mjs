// Five moments of one user, counted in taps and seconds.
import { open, pictures } from './lib.mjs'
async function moment(name, { size = 'phone', now, before } = {}, work) {
  const { browser, page, shot } = await open(size)
  let taps = 0
  const tap = async (target) => { taps++; await target.click() }
  try {
    if (now) { await page.clock.setFixedTime(new Date(now)); await page.goto('/me'); await page.getByRole('region', { name: 'This week' }).waitFor() }
    if (before) await before(page)
    const t = Date.now()
    const note = await work({ page, shot, tap, type: async (field, text) => { taps++; await field.pressSequentially(text) }, choose: async (input, names) => { taps += 2; await input.setInputFiles(names.map((n) => pictures + n)) } })
    console.log(`MOMENT ${name}: ${taps} taps, ${((Date.now() - t) / 1000).toFixed(1)} s. ${note ?? ''}`)
  } catch (e) { console.log(`FAIL ${name}: ${String(e.message).split('\n').slice(0, 6).join(' | ')}`); await shot(`loop-fail-${name.replace(/\W+/g, '-')}`, true).catch(() => {}) }
  await browser.close()
}
const save = (page) => page.getByRole('button', { name: 'Save', exact: true })
const saveSome = (page) => page.getByRole('button', { name: /^Save \d+$/ })
const add = (page) => page.getByRole('link', { name: 'Add', exact: true })
const summary = async (page) => (await page.getByRole('region', { name: 'Summary' }).innerText()).replace(/\s+/g, ' ').slice(0, 200)

await moment('Sunday evening, six quiet days', {}, async ({ page, tap, choose, shot }) => {
  await shot('loop-sunday')
  await choose(page.getByRole('region', { name: 'Catch up' }).locator('input[type=file]'), ['bca-mutasi.jpg', 'gopay-history.jpg'])
  await saveSome(page).waitFor(); await page.waitForTimeout(600); await shot('loop-sunday-check', true)
  const label = await saveSome(page).innerText(); const looks = await page.getByText(/quick look/).count()
  await tap(saveSome(page)); await page.getByRole('heading', { name: /added/ }).waitFor(); await shot('loop-sunday-done')
  await page.goto('/me/activity'); await page.getByRole('button', { name: 'Moved', exact: true }).click(); await page.waitForTimeout(600)
  const moved = await page.getByRole('listitem').allInnerTexts()
  return `${label}, ${looks ? 'some to look at' : 'nothing to look at'}. Moved: ${moved.map((m) => m.replace(/\s+/g, ' ')).join(' / ')}`
})
await moment('till, usual coffee', {}, async ({ page, tap, shot }) => {
  await tap(page.getByRole('region', { name: 'Again' }).getByRole('link', { name: /Kopi Senja/ })); await save(page).waitFor(); await page.waitForTimeout(200); await shot('loop-usual'); await tap(save(page)); await page.getByRole('status').waitFor(); await shot('loop-usual-saved'); return page.getByRole('status').innerText()
})
await moment('till, new coffee typed', {}, async ({ page, tap, type }) => {
  await tap(add(page)); await type(page.getByLabel('Type it in one line'), 'kopi tuku 28rb gopay')
  const question = page.getByRole('group', { name: /Which category/ })
  if (await question.isVisible()) await tap(question.getByRole('button', { name: 'Food & drink' }))
  await tap(save(page)); return page.getByRole('status').innerText()
})
await moment('in a shop, 400.000?', {}, async ({ page, tap, type, shot }) => {
  await tap(add(page)); await type(page.getByLabel('Type it in one line'), 'sepatu 400rb'); await page.getByText(/is left this month/).waitFor(); await shot('loop-shop'); return (await page.getByText(/is left this month/).innerText())
})
await moment('the 25th', { now: '2027-01-25T18:00:00+07:00', before: async (page) => {
  const categories = await (await page.request.get('/api/categories')).json(); const id = (n) => categories.find((c) => c.name === n).id
  for (const [i, r] of [{ type: 'expense', amount: 350000, merchant: 'Internet Rumah', categoryId: id('Bills'), source: 'BCA', every: 'month', starts: '2026-10-25' }].entries()) {
    const answer = await page.request.put(`/api/repeats/00000000-0000-4000-8000-0000000000e${i}`, { data: { ...r, today: '2027-01-24' } }); if (!answer.ok()) throw new Error(await answer.text())
  }
  await page.goto('/me'); await page.getByRole('button', { name: 'Yes', exact: true }).first().waitFor()
} }, async ({ page, tap, shot }) => {
  const before = await summary(page); await shot('loop-25th', true)
  let answered = 0
  while (answered < 9) {
    const more = page.getByRole('button', { name: /more to answer/ }); if (await more.isVisible()) await tap(more)
    const yes = page.getByRole('button', { name: 'Yes', exact: true }); const count = await yes.count(); if (count === 0) break
    await tap(yes.first()); await page.waitForTimeout(500); answered++
  }
  await shot('loop-25th-after', true); return `${answered} answered. Before: ${before} After: ${await summary(page)}`
})
await moment('a bad picture', {}, async ({ page, tap, choose, shot }) => {
  await tap(add(page)); await choose(page.getByLabel('Add from photos'), ['no-payment.jpg']); await page.getByRole('alert').waitFor(); await shot('loop-bad', true); return page.getByRole('alert').innerText()
})
