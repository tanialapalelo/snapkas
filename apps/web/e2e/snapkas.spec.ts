import { expect, test, type Page } from '@playwright/test'

const password = 'a long enough password'
const photo = {
  name: 'receipt.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ),
}

async function signUp(page: Page, email: string) {
  await page.goto('/signup')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign up' }).click()
  await expect(page).toHaveURL(/\/me$/)
}

async function fitsTheScreen(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, `horizontal scroll on ${page.url()}`).toBeLessThanOrEqual(0)
}

const summary = (page: Page) => page.locator('section', { hasText: 'Left this month' })

test('from landing to photo, edit, delete and log out', async ({ page }, info) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Snap it. Done.' })).toBeVisible()
  await fitsTheScreen(page)

  await page.goto('/me')
  await expect(page).toHaveURL(/\/login$/)

  await signUp(page, `a-${info.project.name}@e2e.test`)
  await expect(page.getByText('Nothing saved yet.')).toBeVisible()

  await page.getByLabel('Add from photos').setInputFiles(photo)
  const card = page.getByRole('article', { name: 'receipt.png' })
  await expect(card.getByLabel('Merchant')).toHaveValue('Fake Warung')
  await expect(summary(page), 'nothing is saved before Confirm').not.toContainText('25.000')
  await fitsTheScreen(page)
  await page.screenshot({ path: `test-results/card-${info.project.name}.png`, fullPage: true })
  await card.getByRole('button', { name: 'Confirm' }).click()
  await expect(card).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Saved Fake Warung')
  await expect(summary(page)).toContainText('−Rp 25.000')

  // A card that is not confirmed yet survives a look at another screen.
  await page.getByLabel('Take a photo').setInputFiles({ ...photo, name: 'waiting.png' })
  await page.getByRole('link', { name: 'Transactions' }).click()
  await page.getByRole('link', { name: 'Home' }).click()
  const waiting = page.getByRole('article', { name: 'waiting.png' })
  await expect(waiting.getByLabel('Merchant')).toHaveValue('Fake Warung')
  await waiting.getByRole('button', { name: 'Discard' }).click()

  await page.getByRole('link', { name: 'Transactions' }).click()
  await page.getByText('Add by hand').click()
  await page.getByLabel('Amount').fill('10.000')
  await page.getByLabel('Merchant').fill('Parkir')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Edit Parkir' })).toBeVisible()

  await page.getByRole('button', { name: 'Edit Fake Warung' }).click()
  const editing = page.locator('li', { has: page.getByRole('button', { name: 'Save changes' }) })
  await editing.getByLabel('Amount').fill('40.000')
  await editing.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.locator('li', { hasText: 'Fake Warung' })).toContainText('−Rp 40.000')
  await fitsTheScreen(page)

  await page.getByRole('button', { name: 'Delete Parkir' }).click()
  await page.getByRole('button', { name: 'Yes, delete' }).click()
  await expect(page.getByText('Parkir')).toHaveCount(0)

  await page.getByRole('link', { name: 'Home' }).click()
  await expect(summary(page)).toContainText('−Rp 40.000')
  await page.reload()
  await expect(summary(page), 'still there after a reload').toContainText('−Rp 40.000')

  await page.getByRole('button', { name: 'Log out' }).click()
  await page.goto('/me/transactions')
  await expect(page).toHaveURL(/\/login$/)
})

test('one account never sees or changes another', async ({ page, browser, baseURL }, info) => {
  await signUp(page, `b-${info.project.name}@e2e.test`)
  const categories = await (await page.request.get('/api/categories')).json()
  const mine = {
    id: crypto.randomUUID(),
    type: 'expense',
    amount: 77000,
    merchant: 'Private shop',
    date: new Date().toLocaleDateString('sv-SE'),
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
  await page.goto('/me/transactions')
  await expect(page.getByText('Private shop')).toBeVisible()
})

test('a write from another website is refused', async ({ page }) => {
  const answer = await page.request.post('/api/auth/login', {
    headers: { Origin: 'http://evil.example' },
    data: { email: 'x@e2e.test', password },
  })
  expect(answer.status()).toBe(403)
})
