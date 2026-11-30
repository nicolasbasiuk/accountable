import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { api, CONSOLE, dialog, expect, inDarkMode, open, test } from './support'

type Named = { id: number; name: string }

const box = (page: Page) =>
  page.getByRole('combobox', {
    name: 'Search organizations, contacts and deals',
  })
const list = (page: Page) => page.getByRole('listbox')

test('the whole placeholder fits in the empty box, beside the shortcut', async ({ page }) => {
  await open(page, '/')
  const room = await box(page).evaluate((input: HTMLInputElement) => {
    const style = getComputedStyle(input)
    const context = document.createElement('canvas').getContext('2d')!
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const hint = input.parentElement!.querySelector('kbd')!.getBoundingClientRect()
    const field = input.getBoundingClientRect()
    const start = field.left + parseFloat(style.paddingLeft)
    // The text may run up to a little before the shortcut, and not past the input's own text area, which cuts it off.
    return { needed: context.measureText(input.placeholder).width, available: Math.min(hint.left - 8, field.right - parseFloat(style.paddingRight)) - start }
  })
  expect(room.needed, JSON.stringify(room)).toBeLessThanOrEqual(room.available)
})

test('the box is in the top bar on every page, and Ctrl+K puts the cursor in it, except from an open dialog', async ({ page }) => {
  for (const address of ['/', '/organizations', '/contacts', '/deals', '/pipeline', '/organizations/1']) {
    await open(page, address)
    await expect(page.getByRole('banner').getByRole('combobox')).toHaveAttribute('placeholder', 'Search organizations, contacts and deals')
  }
  await open(page, '/organizations')
  await page.keyboard.press('Control+k')
  await expect(box(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await page.locator('h1').click()
  await expect(box(page)).not.toBeFocused()

  await page.getByRole('button', { name: /^Add/ }).click()
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Control+k')
  // With a dialog open, the rest of the page is hidden from the accessibility tree, so the box is found by its placeholder.
  await expect(page.getByPlaceholder('Search organizations, contacts and deals')).not.toBeFocused()
})

test('part of a name in any case shows the groups with their counts, and opening a result goes to its page', async ({ page }) => {
  const organization = (await api<Named[]>(page, '/organizations'))[0]!
  await open(page, '/')
  await box(page).fill(organization.name.slice(1, 5).toUpperCase())
  const group = page.getByRole('group', { name: /^Organizations/ })
  await expect(group).toBeVisible()
  await expect(group.getByRole('option', { name: new RegExp(organization.name) }).first()).toBeVisible()
  const counts = await api<Record<string, { count: number }>>(page, `/search?q=${encodeURIComponent(organization.name.slice(1, 5))}`)
  await expect(group).toContainText(String(counts.organizations!.count))

  await group
    .getByRole('option', { name: new RegExp(`^${organization.name}`) })
    .first()
    .click()
  await expect(page).toHaveURL(/\/organizations\/\d+$/)
  await expect(list(page)).toHaveCount(0)
  await expect(box(page)).toHaveValue('')
})

test('more than five contacts gives Show all in Contacts, which opens the table with that search', async ({ page }) => {
  const found = await api<{ contacts: { count: number; results: unknown[] } }>(page, '/search?q=a')
  expect(found.contacts.count).toBeGreaterThan(5)
  await open(page, '/')
  await box(page).fill('a')
  await expect(page.getByRole('group', { name: /^Contacts/ }).getByRole('option')).toHaveCount(6)
  await page.getByRole('option', { name: 'Show all in Contacts' }).click()
  await expect(page).toHaveURL(/\/contacts\?search=a$/)
  await expect(page.getByRole('main').getByRole('searchbox')).toHaveValue('a')
  await expect(box(page)).toHaveValue('')
})

test('nothing matching says so, and a failed search says so and offers Try again', async ({ page, problems }) => {
  await open(page, '/')
  await box(page).fill('qqqzzz')
  await expect(page.getByText('Nothing matches “qqqzzz”.')).toBeVisible()

  problems.expect(CONSOLE.failedSave)
  await page.route('**/api/search*', (route) =>
    route.fulfill({
      status: 500,
      json: { message: 'Something went wrong on the server.' },
    }),
  )
  await box(page).fill('qqqzzy')
  await expect(page.getByText('The search failed.')).toBeVisible()
  await page.unroute('**/api/search*')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('The search failed.')).toHaveCount(0)
  await expect(page.getByText('Nothing matches “qqqzzy”.')).toBeVisible()
})

test('with the keyboard only: Down, Enter, then Escape to close and Escape to empty. Clicking elsewhere keeps the text', async ({ page }) => {
  await open(page, '/')
  await page.keyboard.press('Control+k')
  await page.keyboard.type('a')
  await expect(page.getByRole('option').first()).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/(organizations|contacts|deals)\/\d+$/)
  await expect(box(page)).toHaveValue('')

  await box(page).fill('a')
  await expect(page.getByRole('option').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('option')).toHaveCount(0)
  await expect(box(page)).toHaveValue('a')
  await page.keyboard.press('Escape')
  await expect(box(page)).toHaveValue('')

  await box(page).fill('a')
  await expect(page.getByRole('option').first()).toBeVisible()
  // A click on the page behind, by position, since Base UI stops pointer events from reaching it while the list is open.
  await page.mouse.click(900, 600)
  await expect(page.getByRole('option')).toHaveCount(0)
  await expect(box(page)).toHaveValue('a')
})

// The brand's white on Cerulean and Raspberry, which the spec accepts (Q3), as in quality.spec.ts.
const ACCEPTED = ['#118ab2', '#ef476f']

async function violationsOf(page: Page, without: string[] = []) {
  await page.waitForFunction(() => document.getAnimations().every(({ playState }) => playState !== 'running'))
  const { violations } = await new AxeBuilder({ page }).disableRules(without).analyze()
  return violations
    .map(({ id, nodes }) => ({
      id,
      nodes: nodes.filter(({ any }) => !(id === 'color-contrast' && any[0]?.data?.fgColor === '#ffffff' && ACCEPTED.includes(any[0]?.data?.bgColor))).map(({ html }) => html.slice(0, 150)),
    }))
    .filter(({ nodes }) => nodes.length)
}

test('while the list waits for an answer, the box does not say a list is open', async ({ page }) => {
  await page.route('**/api/search*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await open(page, '/')
  await box(page).fill('a')
  await expect(page.getByRole('listbox')).toBeHidden()
  await expect(box(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('option').first()).toBeVisible()
  await expect(box(page)).toHaveAttribute('aria-expanded', 'true')
})

for (const mode of ['light', 'dark'] as const) {
  test(`the results pass the accessibility check in ${mode} mode`, async ({ page }) => {
    if (mode === 'dark') await inDarkMode(page)
    await open(page, '/')
    await box(page).fill('a')
    await expect(page.getByRole('option', { name: 'Show all in Contacts' })).toBeVisible()
    // While a typeable combobox's list is open and its input is outside the list, Base UI hides the rest of the page from
    // the accessibility tree (markOthers), so these three rules can't pass. Every other rule stays on, for the whole page.
    expect(await violationsOf(page, ['aria-hidden-focus', 'landmark-one-main', 'page-has-heading-one'])).toEqual([])

    // The hiding lasts only while the list is open: Tab closes the list, and then nothing is hidden and every rule passes.
    await page.keyboard.press('Tab')
    await expect(page.getByRole('option')).toHaveCount(0)
    await expect(box(page)).not.toBeFocused()
    await expect(page.locator('aside, main, [role="banner"]').and(page.locator('[aria-hidden="true"]'))).toHaveCount(0)
    expect(await violationsOf(page)).toEqual([])
  })
}

test('the results are drawn over the table header of every list', async ({ page }) => {
  for (const address of ['/organizations', '/contacts', '/deals']) {
    await open(page, address)
    await expect(page.getByRole('columnheader').first()).toBeVisible()
    await box(page).fill('an')
    await expect(list(page).getByRole('option').first()).toBeVisible()
    // Every point of the popup, which scrolls the list, sampled down its middle, must belong to it, not to the table under it.
    const covered = await list(page).evaluate((element) => {
      let popup: Element = element
      while (getComputedStyle(popup).overflowY !== 'auto') popup = popup.parentElement!
      const { x, y, width, height } = popup.getBoundingClientRect()
      const hidden: number[] = []
      for (let top = y + 4; top < y + height - 4; top += 8) {
        if (!popup.contains(document.elementFromPoint(x + width / 2, top))) hidden.push(Math.round(top))
      }
      return hidden
    })
    expect(covered, address).toEqual([])
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
  }
})
