import { expect, test, type Page } from '@playwright/test'

const password = 'a long enough password'
/** The fake reader answers by the name of the file. */
const photo = (name = 'receipt.png') => ({
  name,
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ),
})

async function signUp(page: Page, email: string) {
  await page.goto('/signup')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/me$/)
}

async function fitsTheScreen(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `horizontal scroll on ${page.url()}`).toBeLessThanOrEqual(0)
}

const month = new Date().toLocaleDateString('en-GB', { month: 'long' })
const summary = (page: Page) => page.getByRole('region', { name: 'Summary' })
const today = new Date().toLocaleDateString('sv-SE')
const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString('sv-SE')

/** A big window is used, not left empty beside a narrow column. */
async function fillsTheWindow(page: Page) {
  const before = page.viewportSize()!
  await page.setViewportSize({ width: 1920, height: 1080 })
  for (const path of ['/me', '/me/activity', '/me/goals', '/me/report', '/me/add']) {
    await page.goto(path)
    const box = await page.locator('.screen').boundingBox()
    expect(box!.width, `${path} at 1920px`).toBeGreaterThan(1400)
    await fitsTheScreen(page)
  }
  await page.setViewportSize(before)
  await page.goto('/me')
}

async function shot(page: Page, project: string, name: string) {
  await fitsTheScreen(page)
  await page.screenshot({ path: `screenshots/${name}-${project}.png`, fullPage: false })
}

test('from landing to photo, edit, delete and log out', async ({ page }, info) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Snap it. Done.' })).toBeVisible()
  await shot(page, info.project.name, 'landing')

  await page.goto('/me')
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/signup')
  await shot(page, info.project.name, 'signup')

  await signUp(page, `a-${info.project.name}@e2e.test`)
  await expect(page.getByText('Nothing saved yet.')).toBeVisible()

  await page.getByRole('link', { name: 'Add', exact: true }).click()
  await shot(page, info.project.name, 'add')
  await page.getByLabel('Add from photos').setInputFiles(photo())
  const card = page.getByRole('article', { name: 'receipt.png' })
  await expect(card.getByLabel('Place')).toHaveValue('Fake Warung')
  await shot(page, info.project.name, 'check')

  // A photo that is not saved yet survives a look at another screen.
  await page.getByRole('link', { name: 'Back' }).click()
  await expect(summary(page), 'nothing is saved before Save').not.toContainText('25.000')
  await page.getByRole('link', { name: '1 photo waiting to be checked' }).click()
  await page.getByRole('button', { name: 'Save 1' }).click()
  await expect(page.getByRole('heading', { name: '1 item added' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expect(summary(page)).toContainText(`Spent in ${month}Rp 25.000`)

  await page.getByRole('link', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: 'All fields' }).click()
  await page.getByRole('button', { name: 'In', exact: true }).click()
  await page.getByRole('textbox', { name: 'Amount' }).fill('1.000.000')
  await page.getByRole('textbox', { name: 'From' }).fill('Studio')
  await page.getByLabel('Category').selectOption('Salary')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Saved Studio')
  await page.getByRole('link', { name: 'Close' }).click()
  await expect(summary(page)).toContainText('Rp 975.000')
  await expect(summary(page)).toContainText(/a day is left|the last day of the month/)
  await shot(page, info.project.name, 'home')

  await page.getByRole('link', { name: 'Report' }).click()
  await expect(page.getByText('By category')).toBeVisible()
  await page.getByRole('button', { name: 'Write a summary' }).click()
  await expect(page.getByText('This is a sample summary')).toBeVisible()
  await shot(page, info.project.name, 'report')
  await page.getByRole('button', { name: 'year', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Total' })).toContainText(/Rp.1\.000\.000 came in, and Rp.975\.000 of it was kept/)
  await shot(page, info.project.name, 'report-year')

  await page.getByRole('link', { name: 'Goals' }).click()
  await page.getByRole('button', { name: 'Create your first goal' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('Labuan Bajo trip')
  await page.getByRole('textbox', { name: 'Target' }).fill('15.000.000')
  const due = new Date()
  due.setMonth(due.getMonth() + 6, 1)
  await page.getByLabel('Wanted by (optional)').fill(due.toLocaleDateString('sv-SE').slice(0, 7))
  await page.getByRole('button', { name: 'Save goal' }).click()
  await page.getByRole('button', { name: 'Add money' }).click()
  await page.getByRole('button', { name: 'Add to goal' }).click()
  await expect(page.getByRole('status')).toContainText('Added Rp 500.000')
  await expect(page.getByText('saved of Rp 15.000.000, 3%')).toBeVisible()
  await shot(page, info.project.name, 'goals')
  await page.getByRole('link', { name: 'Home' }).click()
  await expect(summary(page)).toContainText('keep Labuan Bajo trip on time')
  await expect(page.getByRole('link', { name: /Labuan Bajo trip/ })).toContainText('3%')

  if (info.project.name === 'desktop') await fillsTheWindow(page)

  await page.getByRole('link', { name: 'Activity' }).click()
  await page.getByLabel('Search shops or amounts').fill('warung')
  await expect(page.getByText('Studio')).toHaveCount(0)
  await page.getByRole('button', { name: /Fake Warung/ }).click()
  await page.getByRole('button', { name: 'Edit Fake Warung' }).click()
  await page.getByRole('textbox', { name: 'Amount' }).fill('40.000')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.locator('li', { hasText: 'Fake Warung' })).toContainText('−40.000')
  await page.getByLabel('Search shops or amounts').fill('')
  await expect(page.getByText('Studio')).toBeVisible()
  await shot(page, info.project.name, 'activity')

  await page.getByRole('button', { name: /Studio/ }).click()
  await page.getByRole('button', { name: 'Delete Studio' }).click()
  await page.getByRole('button', { name: 'Yes, delete' }).click()
  await expect(page.getByText('Studio')).toHaveCount(0)

  await page.getByRole('link', { name: 'Home' }).click()
  await expect(summary(page)).toContainText(`Spent in ${month}Rp 40.000`)
  await page.reload()
  await expect(summary(page), 'still there after a reload').toContainText(`Spent in ${month}Rp 40.000`)

  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  await page.goto('/me/activity')
  await expect(page).toHaveURL(/\/login$/)
})

test('a coffee is typed in one line, comes back as a button, and can be taken back', async ({ page }, info) => {
  await signUp(page, `e-${info.project.name}@e2e.test`)
  await page.goto('/me/add')
  const line = page.getByLabel('Type it in one line')
  await expect(line).toBeFocused()

  // The first time Snapkas asks for the category, by keyboard: Enter goes to it.
  await page.keyboard.type('kopi senja 25rb gopay')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Bills' })).toBeFocused()
  await page.getByRole('button', { name: 'Food & drink' }).click()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toContainText('Saved Kopi senja')

  // From then on it knows.
  await page.keyboard.type('kopi senja 25rb kemarin')
  await expect(page.getByLabel('What Snapkas understood')).toContainText('Food & drink')
  await shot(page, info.project.name, 'add-line')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toContainText('yesterday')

  // Two taps for the usual coffee, and one to take it back.
  await page.goto('/me')
  await page.getByRole('region', { name: 'Again' }).getByRole('link', { name: /Kopi senja/ }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('today')
  const listed = async () => (await (await page.request.get(`/api/transactions?from=${yesterday}&to=${today}`)).json()).transactions.length
  expect(await listed()).toBe(3)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('status')).toHaveCount(0)
  expect(await listed()).toBe(2)
})

test('a history with nine rows is saved in three taps, and only once', async ({ page }, info) => {
  await signUp(page, `c-${info.project.name}@e2e.test`)
  await page.getByRole('link', { name: 'Add', exact: true }).click()
  await page.getByLabel('Add from photos').setInputFiles(photo('history.png'))
  await expect(page.getByRole('heading', { name: '9 payments' })).toBeVisible()
  await shot(page, info.project.name, 'check-history')
  await page.getByRole('button', { name: 'Save 9' }).click()
  await expect(page.getByRole('heading', { name: '9 items added' })).toBeVisible()

  // The top-up of yesterday only moved: it is in the list and in no total.
  await page.goto(`/me/activity?month=${yesterday.slice(0, 7)}`)
  await page.getByRole('button', { name: 'Moved', exact: true }).click()
  await expect(page.getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('listitem')).toContainText('Top Up GoPay')
  await expect(page.getByRole('main').locator('p', { hasText: 'Spent' })).toContainText(/Spent Rp.0\./)

  // The same history again, with a coffee that is new.
  await page.goto('/me/add')
  await page.getByLabel('Add from photos').setInputFiles([photo('history.png'), photo('receipt.png')])
  await expect(page.getByText('9 already in Snapkas', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Save 1' }).click()
  await expect(page.getByRole('status')).toContainText('9 were already in Snapkas.')
})

test('rent waits on Home on its day, and is saved only after Yes', async ({ page }, info) => {
  await signUp(page, `f-${info.project.name}@e2e.test`)
  const categories: { id: string; name: string }[] = await (await page.request.get('/api/categories')).json()
  const bills = categories.find((c) => c.name === 'Bills')!.id
  const lastWeek = new Date(Date.now() - 7 * 86_400_000).toLocaleDateString('sv-SE')
  const internet = { type: 'expense', amount: 350_000, merchant: 'Internet', source: 'BCA', categoryId: bills }
  const entry = { ...internet, id: crypto.randomUUID(), date: lastWeek }
  expect((await page.request.post('/api/transactions', { data: entry })).status()).toBe(201)

  // Made from an entry in the list.
  await page.goto(`/me/activity?month=${lastWeek.slice(0, 7)}`)
  await page.getByRole('button', { name: /Internet/ }).click()
  await page.getByRole('button', { name: 'Repeat Internet' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Week' }).click()
  await shot(page, info.project.name, 'repeat')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const saved = async () => (await (await page.request.get(`/api/transactions?from=${today}&to=${today}`)).json()).transactions
  await page.goto('/me')
  const due = page.getByRole('region', { name: 'Internet' })
  await expect(due).toContainText('Rp 350.000. Paid?')
  await expect(summary(page)).toContainText('is still to be paid')
  await shot(page, info.project.name, 'home-due')
  expect(await saved()).toHaveLength(0)

  await due.getByRole('button', { name: 'Other amount' }).click()
  await due.getByRole('textbox').fill('362.000')
  await due.getByRole('button', { name: 'Save' }).click()
  await expect(due).toHaveCount(0)
  expect(await saved()).toMatchObject([{ merchant: 'Internet', amount: 362_000, date: today }])

  await page.goto('/me/settings')
  await shot(page, info.project.name, 'settings')
  await page.getByRole('button', { name: 'Stop Internet' }).click()
  await page.getByRole('button', { name: 'Yes, stop' }).click()
  await expect(page.getByRole('button', { name: 'Stop Internet' })).toHaveCount(0)
})

/** What Android does when Snapkas is picked in the share menu. */
async function shareTo(page: Page, ...files: ReturnType<typeof photo>[]) {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await page.evaluate(() => {
    document.body.innerHTML = '<form method="post" action="/share" enctype="multipart/form-data"><input type="file" name="photos" multiple><button>Share</button></form>'
  })
  await page.locator('input[type=file]').setInputFiles(files)
  await page.getByRole('button', { name: 'Share' }).click()
}

const waitingPictures = (page: Page) => page.evaluate(async () => (await (await caches.open('shared-pictures')).keys()).length)

test('a shared picture opens on Check, also when somebody has to log in first', async ({ page }, info) => {
  // The share menu opens the installed app, not a tab.
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window)
    window.matchMedia = (query) => (query === '(display-mode: browser)' ? ({ matches: false } as MediaQueryList) : real(query))
  })
  await signUp(page, `g-${info.project.name}@e2e.test`)
  await shareTo(page, photo('history.png'), photo('receipt.png'))
  await expect(page).toHaveURL(/\/me\/check$/)
  await expect(page.getByRole('article', { name: 'history.png' }).getByText('9 payments')).toBeVisible()
  await expect(page.getByRole('article', { name: 'receipt.png' })).toBeVisible()
  await expect.poll(() => waitingPictures(page)).toBe(0)

  await page.context().clearCookies()
  await page.goto('/login')
  await shareTo(page, photo('receipt.png'))
  await expect(page).toHaveURL(/\/login$/)
  expect(await waitingPictures(page)).toBe(1)
  await page.getByLabel('Email').fill(`g-${info.project.name}@e2e.test`)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/\/me\/check$/)
  await expect(page.getByRole('article', { name: 'receipt.png' })).toBeVisible()
  await expect.poll(() => waitingPictures(page)).toBe(0)
})

test('another website cannot make Snapkas read its pictures', async ({ page, baseURL }, info) => {
  await signUp(page, `i-${info.project.name}@e2e.test`)
  await page.evaluate(() => navigator.serviceWorker.ready)
  let reads = 0
  page.on('request', (request) => void (request.url().endsWith('/api/extractions') && reads++))
  // It hides where it comes from, which leaves the referrer empty.
  await page.route('http://evil.example/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<meta name="referrer" content="no-referrer"><form method="post" action="${baseURL}/share" enctype="multipart/form-data"><input type="file" name="photos"><button>Win a prize</button></form>`,
    }),
  )
  await page.goto('http://evil.example/')
  await page.locator('input[type=file]').setInputFiles(photo('history.png'))
  await page.getByRole('button', { name: 'Win a prize' }).click()
  const offer = page.getByRole('region', { name: 'Shared pictures' })
  await expect(offer).toContainText('If that was you')
  await page.goto('/me')
  await expect(offer).toBeVisible()
  expect(reads).toBe(0)
  await offer.getByRole('button', { name: 'Remove' }).click()
  await expect.poll(() => waitingPictures(page)).toBe(0)
})

test('categories are the user\'s own, and everything can be taken out', async ({ page }, info) => {
  await signUp(page, `h-${info.project.name}@e2e.test`)
  const categories: { id: string; name: string }[] = await (await page.request.get('/api/categories')).json()
  const idOf = (name: string) => categories.find((c) => c.name === name)!.id
  const fiveDaysAgo = new Date(Date.now() - 5 * 86_400_000).toLocaleDateString('sv-SE')
  const entry = (merchant: string, category: string) => ({ id: crypto.randomUUID(), type: 'expense', amount: 90_000, merchant, date: fiveDaysAgo, categoryId: idOf(category), source: 'BCA' })
  for (const data of [entry('=1+1', 'Shopping'), entry('Warung', 'Food & drink')]) expect((await page.request.post('/api/transactions', { data })).status()).toBe(201)

  // Five quiet days: Home offers to fill them, until it is closed.
  await page.goto('/me')
  const catchUp = page.getByRole('region', { name: 'Catch up' })
  await expect(catchUp).toContainText('Nothing since')
  await expect(page.getByRole('region', { name: 'This week' })).toContainText('You spent')
  await shot(page, info.project.name, 'home-catch-up')
  await catchUp.getByRole('button', { name: 'Not now' }).click()
  await page.reload()
  await expect(page.getByRole('region', { name: 'This week' })).toBeVisible()
  await expect(catchUp).toHaveCount(0)

  await page.goto('/me/settings')
  await page.getByRole('button', { name: 'Change Food & drink' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('Name').fill('Makan')
  await sheet.getByLabel(/Limit for a month/).fill('1.500.000')
  await shot(page, info.project.name, 'category')
  await sheet.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Change Shopping' }).click()
  await expect(sheet.getByRole('button', { name: 'Delete' })).toHaveCount(0)
  await sheet.getByLabel(/Put everything/).selectOption({ label: '🍜 Makan' })
  await sheet.getByRole('button', { name: 'Merge' }).click()
  await expect(page.getByRole('button', { name: 'Change Shopping' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Change Makan' })).toContainText('Rp 1.500.000 a month')

  const downloading = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download everything' }).click()
  const file = await downloading
  expect(file.suggestedFilename()).toBe('snapkas.csv')
  const table = await (await page.request.get('/api/export')).text()
  expect(table).toContain(`${fiveDaysAgo},Spent,90000,'=1+1,Makan,BCA`)

  if (fiveDaysAgo.slice(0, 7) === today.slice(0, 7)) {
    await page.goto('/me/report')
    await expect(page.getByText(/Rp.1\.320\.000 left of Rp.1\.500\.000/)).toBeVisible()
  }
})

test('a picture that cannot be read says so and can be typed in', async ({ page }, info) => {
  await signUp(page, `d-${info.project.name}@e2e.test`)
  await page.goto('/me/add')
  await page.getByLabel('Add from photos').setInputFiles(photo('empty.png'))
  await expect(page.getByRole('alert')).toContainText('No payment found in this picture')
  await page.getByRole('textbox', { name: 'Amount' }).fill('12.000')
  await page.getByRole('textbox', { name: 'Place' }).fill('Parkir')
  await page.getByLabel('Category').selectOption('Transport')
  await page.getByRole('button', { name: 'Save 1' }).click()
  await expect(page.getByRole('heading', { name: '1 item added' })).toBeVisible()
})

test('one account never sees or changes another', async ({ page, browser, baseURL }, info) => {
  await signUp(page, `b-${info.project.name}@e2e.test`)
  const categories = await (await page.request.get('/api/categories')).json()
  const mine = {
    id: crypto.randomUUID(),
    type: 'expense',
    amount: 77000,
    merchant: 'Private shop',
    date: today,
    categoryId: categories[0].id,
    source: '',
  }
  expect((await page.request.post('/api/transactions', { data: mine })).status()).toBe(201)

  // The other account is the one the first test made.
  const other = await (await browser.newContext({ baseURL })).newPage()
  await other.goto('/login')
  await other.getByLabel('Email').fill(`a-${info.project.name}@e2e.test`)
  await other.getByLabel('Password').fill('not the password')
  await other.getByRole('button', { name: 'Log in' }).click()
  await expect(other.getByRole('alert')).toContainText('wrong email or password')
  await other.getByLabel('Password').fill(password)
  await other.getByRole('button', { name: 'Log in' }).click()
  await expect(other).toHaveURL(/\/me$/)
  await expect(other.getByText('Private shop')).toHaveCount(0)

  const url = `/api/transactions/${mine.id}`
  expect((await other.request.delete(url)).status()).toBe(404)
  expect((await other.request.put(url, { data: mine })).status()).toBe(404)
  await page.goto('/me/activity')
  await expect(page.getByText('Private shop')).toBeVisible()
})

test('a new password logs out every other device', async ({ page, browser, baseURL }, info) => {
  const email = `j-${info.project.name}@e2e.test`
  await signUp(page, email)
  const other = await (await browser.newContext({ baseURL })).newPage()
  await other.goto('/login')
  await other.getByLabel('Email').fill(email)
  await other.getByLabel('Password').fill(password)
  await other.getByRole('button', { name: 'Log in' }).click()
  await expect(other).toHaveURL(/\/me$/)

  await page.goto('/me/settings')
  await page.getByRole('button', { name: 'Change password' }).click()
  await page.getByLabel('Current password').fill(password)
  await page.getByLabel('New password').fill('another long password')
  await shot(page, info.project.name, 'password')
  await page.getByRole('button', { name: 'Change it' }).click()
  await expect(page.getByText('Your password is changed.')).toBeVisible()

  await other.goto('/me')
  await expect(other).toHaveURL(/\/login$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Settings' }), 'this device stays logged in').toBeVisible()
})

test('a write from another website is refused', async ({ page }) => {
  const answer = await page.request.post('/api/auth/login', {
    headers: { Origin: 'http://evil.example' },
    data: { email: 'x@e2e.test', password },
  })
  expect(answer.status()).toBe(403)
})
