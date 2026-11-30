import AxeBuilder from '@axe-core/playwright'
import { API_PORT, CONSOLE, expect, inDarkMode, open, test, WEB_PORT } from './support'

const TEAMMATES = ['Alice Moreau', 'Ben Carter', 'Joanna Wright']
const ADDRESSES = ['/', '/organizations', '/contacts', '/deals', '/pipeline', '/organizations/1', '/contacts/1', '/deals/1']

test.describe('signed out', () => {
  test.use({ signedOut: true })

  test('every section and record shows the teammates, and choosing one opens that address', async ({ page }) => {
    for (const address of ADDRESSES) {
      await open(page, address)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in')
      await expect(page.getByRole('navigation')).toHaveCount(0)
      await expect(page.locator('header')).toHaveCount(0)
      for (const name of TEAMMATES) await expect(page.getByRole('button', { name })).toBeVisible()
    }
    await open(page, '/contacts/1')
    await page.getByRole('button', { name: 'Ben Carter' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Marcus Webb')
    await expect(page).toHaveURL('/contacts/1')
  })

  test('the API answers 401', async ({ request }) => {
    for (const address of ['/me', '/organizations', '/deals/1', '/dashboard']) {
      const answer = await request.get(`http://127.0.0.1:${API_PORT}/api${address}`)
      expect(answer.status(), address).toBe(401)
      expect(await answer.json()).toMatchObject({ message: 'Sign in to continue.' })
    }
  })

  test('the keyboard reaches each teammate, and Enter signs in', async ({ page }) => {
    await open(page, '/deals')
    for (const name of TEAMMATES) {
      await page.keyboard.press('Tab')
      await expect(page.getByRole('button', { name })).toBeFocused()
    }
    await page.getByRole('button', { name: 'Alice Moreau' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Deals')
  })

  for (const mode of ['light', 'dark'] as const) {
    test(`the sign-in screen passes the accessibility check in ${mode} mode`, async ({ page }) => {
      if (mode === 'dark') await inDarkMode(page)
      await open(page, '/')
      await expect(page.getByRole('button', { name: 'Ben Carter' })).toBeVisible()
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(' ')}`)).toEqual([])
    })
  }
})

test('you stay signed in after a reload, in a new tab, and in a new browser given the same storage', async ({
  page,
  context,
  browser,
}) => {
  await open(page, '/organizations')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Organizations')
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Organizations')
  const tab = await context.newPage()
  await open(tab, '/contacts')
  await expect(tab.getByRole('heading', { level: 1 })).toHaveText('Contacts')

  const browserAgain = await browser.newContext({ storageState: await context.storageState(), baseURL: `http://localhost:${WEB_PORT}` })
  const again = await browserAgain.newPage()
  await open(again, '/deals')
  await expect(again.getByRole('heading', { level: 1 })).toHaveText('Deals')
  await browserAgain.close()
})

test('when the sign-in ends, the next request shows the sign-in screen, and signing in goes back to the same page', async ({
  page,
  problems,
}) => {
  problems.expect(CONSOLE.signedOut)
  await open(page, '/deals/1')
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Sign in')
  // The server no longer accepts it, as when a token has run out.
  await page.evaluate(() => localStorage.setItem('accountable-teammate', 'teammate:nobody'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in')
  await page.getByRole('button', { name: 'Joanna Wright' }).click()
  await expect(page).toHaveURL('/deals/1')
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Sign in')
})
