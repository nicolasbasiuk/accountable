import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, inDarkMode, open, test } from './support'

const ACCEPTED = ['#118ab2', '#ef476f']
const ADDRESSES = [
  '/',
  '/organizations',
  '/contacts',
  '/deals',
  '/pipeline',
  '/organizations/1',
  '/contacts/1',
  '/deals/1',
]

const button = (page: Page) => page.getByRole('button', { name: 'Account menu, Alice Moreau' })
const menu = (page: Page) => page.getByRole('menu')

test('the initials are in a Sea Green circle at the right of the top bar on every page, and the menu holds what it should', async ({
  page,
}) => {
  for (const address of ADDRESSES) {
    await open(page, address)
    const circle = page.getByRole('banner').getByRole('button', { name: 'Account menu, Alice Moreau' })
    await expect(circle, address).toHaveAccessibleName('Account menu, Alice Moreau')
    await expect(circle.locator('[aria-hidden=true]'), address).toHaveText('AM')
    const style = await circle.evaluate((element) => {
      const { backgroundColor, borderRadius, width, height } = getComputedStyle(element)
      return {
        backgroundColor,
        borderRadius,
        width,
        height,
        right: element.getBoundingClientRect().right,
      }
    })
    expect(style.backgroundColor, address).toBe('rgb(6, 214, 160)')
    expect(style.width, address).toBe('32px')
    expect(style.width, address).toBe(style.height)
    expect(parseFloat(style.borderRadius), address).toBeGreaterThanOrEqual(parseFloat(style.width) / 2)
    expect(style.right, address).toBeGreaterThan((page.viewportSize()?.width ?? 0) - 100)
  }

  await open(page, '/')
  await button(page).click()
  await expect(menu(page).getByText('Alice Moreau', { exact: true })).toBeVisible()
  await expect(menu(page).getByText(/@/)).toBeVisible()
  for (const name of ['Light', 'Dark', 'System']) await expect(page.getByRole('menuitemradio', { name })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeVisible()

  const circle = (await button(page).boundingBox())!
  const popup = (await menu(page).boundingBox())!
  expect(Math.abs(popup.x + popup.width - (circle.x + circle.width))).toBeLessThanOrEqual(2)
})

test('Enter, Space and Down open the menu, the arrows move through it, and Escape closes it and gives the focus back', async ({
  page,
}) => {
  await open(page, '/')
  await expect(page.getByRole('button', { name: 'Account menu, Alice Moreau' })).toBeVisible()
  for (const key of ['Enter', 'Space', 'ArrowDown']) {
    await button(page).focus()
    await page.keyboard.press(key)
    await expect(menu(page), key).toBeVisible()
    // Opening with the keyboard lands on the first choice.
    await expect(page.getByRole('menuitemradio').first(), key).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('menuitemradio').nth(1)).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(page.getByRole('menuitemradio').first()).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu(page), key).toBeHidden()
    await expect(button(page), key).toBeFocused()
  }
})

test('Sign out shows the sign-in screen in every tab. After signing in as Ben, the menu names Ben and every page loads again from the server', async ({
  page,
  context,
}) => {
  const other = await context.newPage()
  await open(page, '/deals/1')
  await open(other, '/contacts')
  await button(page).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in')
  await expect(other.getByRole('heading', { level: 1 })).toHaveText('Sign in')

  await other.getByRole('button', { name: 'Ben Carter' }).click()
  await expect(other.getByRole('heading', { level: 1 })).toHaveText('Contacts')
  await expect(other.getByRole('button', { name: 'Account menu, Ben Carter' })).toBeVisible()
  await expect(other.getByRole('button', { name: 'Account menu, Alice Moreau' })).toHaveCount(0)

  // Nothing of Alice's is kept: every request goes to the server again.
  const requests: string[] = []
  other.on('request', (request) => {
    if (request.url().includes('/api/')) requests.push(new URL(request.url()).pathname)
  })
  for (const address of ADDRESSES) {
    await open(other, address)
    await expect(other.getByRole('button', { name: 'Account menu, Ben Carter' })).toBeVisible()
  }
  expect(requests).toContain('/api/me')
  expect(requests).toContain('/api/dashboard')
})

for (const mode of ['light', 'dark'] as const) {
  test(`the open menu passes the accessibility check in ${mode} mode`, async ({ page }) => {
    if (mode === 'dark') await inDarkMode(page)
    await open(page, '/')
    await button(page).click()
    await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).analyze()
    // The brand's white on Cerulean and Raspberry, which the spec accepts (Q3), as in quality.spec.ts.
    const left = violations
      .map(({ id, nodes }) => ({
        id,
        nodes: nodes
          .filter(
            ({ any }) =>
              !(
                id === 'color-contrast' &&
                any[0]?.data?.fgColor === '#ffffff' &&
                ACCEPTED.includes(any[0]?.data?.bgColor)
              ),
          )
          .map((node) => String(node.target)),
      }))
      .filter(({ nodes }) => nodes.length)
    expect(left).toEqual([])
  })
}

test('the open menu is drawn over the table header of every list', async ({ page }) => {
  for (const address of ['/organizations', '/contacts', '/deals']) {
    await open(page, address)
    await expect(page.getByRole('columnheader').first()).toBeVisible()
    await button(page).click()
    await expect(menu(page)).toBeVisible()
    await menu(page).evaluate((element) => Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)))
    for (const item of await menu(page).getByRole('menuitemradio').all()) {
      const name = await item.textContent()
      // The point a click on the item lands on must belong to the menu, not to whatever is under it.
      const covered = await item.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return !element.closest('[role=menu]')!.contains(document.elementFromPoint(x + width / 2, y + height / 2))
      })
      expect(covered, `${address} ${name}`).toBe(false)
    }
  }
})
