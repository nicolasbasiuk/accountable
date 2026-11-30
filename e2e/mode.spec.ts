import type { Locator, Page } from '@playwright/test'
import {
  dialog,
  expect,
  inDarkMode,
  MODE_KEY,
  open,
  panel,
  question,
  shownMode,
  signInAs,
  test,
  WEB_PORT,
} from './support'

const SECTIONS = ['/', '/organizations', '/contacts', '/deals', '/pipeline']
const SCREENS = [
  '/',
  '/organizations',
  '/organizations/1',
  '/contacts',
  '/contacts/1',
  '/deals',
  '/deals/1',
  '/pipeline',
  '/nowhere',
]

const menuButton = (page: Page) => page.getByRole('button', { name: /^Account menu/ })
const theme = (page: Page, name: 'Light' | 'Dark' | 'System') => page.getByRole('menuitemradio', { name })

/** Opens the menu under the initials, and chooses a theme. The menu stays open, so Escape closes it. */
async function choose(page: Page, name: 'Light' | 'Dark' | 'System') {
  await menuButton(page).click()
  await theme(page, name).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toBeHidden()
}

const background = (part: Locator) => part.evaluate((element) => getComputedStyle(element).backgroundColor)

/** On the pipeline: the page, its text, the first card and Won's block. */
async function pipelineColors(page: Page) {
  return {
    page: await background(page.locator('body')),
    text: await page.locator('body').evaluate((body) => getComputedStyle(body).color),
    card: await background(page.getByRole('article').first()),
    won: await background(page.getByRole('region', { name: 'Won', exact: true }).locator(':scope > div').first()),
    scheme: await page.locator('html').evaluate((html) => getComputedStyle(html).colorScheme),
  }
}

const LIGHT = {
  page: 'rgb(240, 244, 245)',
  text: 'rgb(7, 59, 76)',
  card: 'rgb(255, 255, 255)',
  won: 'rgb(7, 59, 76)',
  scheme: 'normal',
}
const DARK = {
  page: 'rgb(4, 35, 46)',
  text: 'rgb(205, 216, 219)',
  card: 'rgb(0, 0, 0)',
  won: 'rgb(205, 216, 219)',
  scheme: 'dark',
}

/** Opens a screen and waits for its content. */
async function openFully(page: Page, address: string) {
  await open(page, address)
  await expect(page.locator('tbody tr, article, li, main a').first()).toBeVisible()
}

/** What shows a white surface: a background, or an SVG shape's fill or stroke. Icons and text follow their text color. */
const whiteParts = (page: Page) =>
  page.evaluate(() => {
    const white = 'rgb(255, 255, 255)'
    return [...document.querySelectorAll('body *')]
      .filter((part) => {
        const style = getComputedStyle(part)
        if (style.visibility === 'hidden' || !part.getClientRects().length) return false
        const shape =
          part.matches('rect, circle, ellipse, path, line, polyline, polygon') && !part.closest('svg.lucide')
        return style.backgroundColor === white || (shape && (style.fill === white || style.stroke === white))
      })
      .map((part) => part.outerHTML.slice(0, 150))
  })

test('a fresh browser starts light, with Light ticked in the menu, on every section', async ({ page }) => {
  for (const address of SECTIONS) {
    await open(page, address)
    await menuButton(page).click()
    await expect(theme(page, 'Light'), address).toHaveAttribute('aria-checked', 'true')
    await expect(theme(page, 'Dark'), address).toHaveAttribute('aria-checked', 'false')
    await expect(theme(page, 'System'), address).toHaveAttribute('aria-checked', 'false')
    expect(await shownMode(page), address).toBe('light')
  }
})

test('choosing Dark darkens everything at once, and it stays dark after a reload and on another section. Light goes back', async ({
  page,
}) => {
  await openFully(page, '/pipeline')
  expect(await pipelineColors(page)).toEqual(LIGHT)
  await choose(page, 'Dark')
  expect(await pipelineColors(page)).toEqual(DARK)

  await page.reload()
  await openFully(page, '/pipeline')
  expect(await pipelineColors(page)).toEqual(DARK)
  await openFully(page, '/')
  expect(await background(panel(page, 'Figures'))).toBe('rgb(0, 0, 0)')

  await choose(page, 'Light')
  expect(await background(panel(page, 'Figures'))).toBe('rgb(255, 255, 255)')
  await openFully(page, '/pipeline')
  await page.reload()
  await openFully(page, '/pipeline')
  expect(await pipelineColors(page)).toEqual(LIGHT)
})

test('System follows the device, and switches the moment the device does', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openFully(page, '/pipeline')
  await choose(page, 'System')
  expect(await pipelineColors(page)).toEqual(LIGHT)

  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => shownMode(page)).toBe('dark')
  expect(await pipelineColors(page)).toEqual(DARK)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(() => shownMode(page)).toBe('light')

  // A fixed choice ignores the device, and System is still ticked after a reload.
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => shownMode(page)).toBe('dark')
  await page.reload()
  await openFully(page, '/pipeline')
  expect(await shownMode(page)).toBe('dark')
  await menuButton(page).click()
  await expect(theme(page, 'System')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')
  await choose(page, 'Light')
  expect(await shownMode(page)).toBe('light')
})

test('a second tab switches when the first does', async ({ page, context }) => {
  const other = await context.newPage()
  await open(page, '/')
  await open(other, '/deals')
  await choose(page, 'Dark')
  await expect.poll(() => shownMode(other)).toBe('dark')
  await menuButton(other).click()
  await expect(theme(other, 'Dark')).toHaveAttribute('aria-checked', 'true')
  await other.keyboard.press('Escape')
  await choose(page, 'Light')
  await expect.poll(() => shownMode(other)).toBe('light')
})

/** What the page's mode was when its body first appeared. */
const markModeAtBody = (page: Page) =>
  page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.body) return
      document.documentElement.dataset.modeAtBody = document.documentElement.dataset.mode ?? 'light'
      observer.disconnect()
    }).observe(document, { childList: true, subtree: true })
  })
const modeAtBody = (page: Page) => page.evaluate(() => document.documentElement.dataset.modeAtBody)

test('with Dark chosen, or System on a dark device, the page is already dark when its body first appears', async ({
  page,
  browser,
}) => {
  await inDarkMode(page)
  await markModeAtBody(page)
  await open(page, '/')
  expect(await modeAtBody(page)).toBe('dark')

  const dark = await browser.newContext({
    baseURL: `http://localhost:${WEB_PORT}`,
    colorScheme: 'dark',
  })
  const system = await dark.newPage()
  await signInAs(system, 'Alice')
  await system.addInitScript((key) => {
    if (location.protocol.startsWith('http')) localStorage.setItem(key, 'system')
  }, MODE_KEY)
  await markModeAtBody(system)
  await open(system, '/')
  expect(await modeAtBody(system)).toBe('dark')
  await dark.close()
})

test('the choice is still there after signing out, and the sign-in screen follows it', async ({ page }) => {
  await open(page, '/')
  await choose(page, 'Dark')
  await menuButton(page).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in')
  expect(await shownMode(page)).toBe('dark')
  expect(await background(page.locator('body'))).toBe(DARK.page)

  await page.getByRole('button', { name: 'Alice Moreau' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dashboard')
  await menuButton(page).click()
  await expect(theme(page, 'Dark')).toHaveAttribute('aria-checked', 'true')
})

test('a new browser starts light, whatever another one chose', async ({ page, browser }) => {
  await open(page, '/')
  await choose(page, 'Dark')
  expect(await shownMode(page)).toBe('dark')

  const another = await browser.newContext({
    baseURL: `http://localhost:${WEB_PORT}`,
  })
  const fresh = await another.newPage()
  await signInAs(fresh, 'Alice')
  await open(fresh, '/')
  await menuButton(fresh).click()
  await expect(theme(fresh, 'Light')).toHaveAttribute('aria-checked', 'true')
  expect(await shownMode(fresh)).toBe('light')
  await another.close()
})

test('in dark mode, nothing shows a white surface: screens, forms, menus, pickers, tooltips, messages, the user menu, the search results and the sign-in screen', async ({
  page,
}) => {
  await inDarkMode(page)
  for (const address of SCREENS) {
    await openFully(page, address)
    expect(await whiteParts(page), address).toEqual([])
  }

  const tooltip = page.getByText(/^\$[\d,]+ open value$/)
  await openFully(page, '/')
  await panel(page, 'Open deals by stage')
    .getByRole('img', { name: /^Proposal/ })
    .hover()
  await expect(tooltip).toBeVisible()
  expect(await whiteParts(page), 'chart tooltip').toEqual([])
  const chart = panel(page, 'Revenue won by month').locator('svg.recharts-surface').first()
  await chart.focus()
  await page.keyboard.press('ArrowRight')
  await expect(panel(page, 'Revenue won by month').locator('.recharts-tooltip-wrapper')).toBeVisible()
  expect(await whiteParts(page), 'line chart tooltip').toEqual([])

  await openFully(page, '/deals')
  await page.getByRole('button', { name: 'Add deal' }).click()
  await dialog(page).getByRole('button', { name: 'Add deal' }).click()
  await expect(
    dialog(page)
      .getByText(/^Enter a/)
      .first(),
  ).toBeVisible()
  expect(await whiteParts(page), 'form with problems').toEqual([])
  await dialog(page).getByRole('button', { name: 'Show every contact' }).click()
  await expect(page.getByRole('option').first()).toBeVisible()
  expect(await whiteParts(page), 'contact picker').toEqual([])
  await page.keyboard.press('Escape')
  await dialog(page).getByRole('combobox', { name: 'Stage' }).click()
  await expect(page.getByRole('option').first()).toBeVisible()
  expect(await whiteParts(page), 'stage menu').toEqual([])
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()

  await page
    .getByRole('button', { name: /^Delete/ })
    .first()
    .click()
  await expect(question(page).getByText("This can't be undone.")).toBeVisible()
  expect(await whiteParts(page), 'delete question').toEqual([])
  await question(page).getByRole('button', { name: 'Delete deal' }).click()
  await expect(page.getByText(/^Deleted/)).toBeVisible()
  expect(await whiteParts(page), 'message').toEqual([])

  await openFully(page, '/')
  await menuButton(page).click()
  await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeVisible()
  expect(await whiteParts(page), 'user menu').toEqual([])
  await page.keyboard.press('Escape')

  await page.getByRole('combobox', { name: 'Search organizations, contacts and deals' }).fill('a')
  await expect(page.getByRole('listbox')).toBeVisible()
  expect(await whiteParts(page), 'search results').toEqual([])
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toBeHidden()

  await menuButton(page).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in')
  expect(await whiteParts(page), 'sign-in screen').toEqual([])
})
