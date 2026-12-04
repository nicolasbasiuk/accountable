import type { ChildProcess } from 'node:child_process'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { ROOT, startBackend, startFrontend, stop, waitFor } from '../scripts/lib.mjs'
import { api, API_PORT, DATABASE, expect, open, signInAs, test, TODAY } from './support'

// The copilot, with the stand-in for OpenRouter in fake-openrouter.ts (K10).

type Deal = { id: number; name: string; stage: string; days_late: number }

const copilotButton = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Copilot' })
const panel = (page: Page) => page.getByRole('complementary', { name: 'Copilot' })
const box = (page: Page) => panel(page).getByRole('textbox', { name: 'Message' })
const conversation = (page: Page) => panel(page).getByRole('log')

async function openCopilot(page: Page, address = '/') {
  await open(page, address)
  await copilotButton(page).click()
  await expect(box(page)).toBeFocused()
}

async function say(page: Page, text: string) {
  await box(page).fill(text)
  await box(page).press('Enter')
}

/** A new deal in Proposal, with a name no sample deal has, so a search for it finds it first. */
async function proposalDeal(page: Page): Promise<Deal> {
  const added = await page.request.post(`http://127.0.0.1:${API_PORT}/api/deals`, {
    data: { name: 'Harbor Freight renewal', stage: 'proposal', value: 82_000, close_date: '2026-12-15' },
  })
  expect(added.ok()).toBe(true)
  return api<Deal>(page, `/deals/${((await added.json()) as { id: number }).id}`)
}

test('the button opens the panel, Escape closes it, and the conversation stays between pages', async ({ page }) => {
  await openCopilot(page)
  await expect(copilotButton(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(panel(page)).toContainText("Ask about your organizations, contacts, deals and follow-ups, or ask for a change. I'll check with you before changing anything.")

  await say(page, 'Hello')
  await expect(conversation(page)).toContainText('I can help with your organizations')
  await page.getByRole('navigation').getByRole('link', { name: 'Deals' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Deals')
  await expect(conversation(page)).toContainText('I can help with your organizations')

  await box(page).focus()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toHaveCount(0)
  await expect(copilotButton(page)).toBeFocused()
  await expect(copilotButton(page)).toHaveAttribute('aria-expanded', 'false')

  await copilotButton(page).click()
  await expect(conversation(page)).toContainText('I can help with your organizations')
  await panel(page).getByRole('button', { name: 'New chat' }).click()
  await expect(conversation(page)).not.toContainText('I can help with your organizations')

  await say(page, 'Hello again')
  await page.reload()
  await copilotButton(page).click()
  await expect(conversation(page)).not.toContainText('Hello again')
})

test('the account menu opens over the panel, and every item in it can be used', async ({ page }) => {
  await openCopilot(page)
  await page.getByRole('button', { name: /^Account menu/ }).click()
  const menu = page.getByRole('menu')
  for (const name of ['Light', 'Dark', 'System']) {
    await expect(menu.getByRole('menuitemradio', { name })).toBeVisible()
  }
  // A trial click fails if anything, such as the panel, would take the click instead.
  for (const item of [
    menu.getByRole('menuitemradio', { name: 'Dark' }),
    menu.getByRole('menuitem', { name: 'Sign out' }),
  ]) {
    await item.click({ trial: true, timeout: 2_000 })
  }
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeVisible()
})

test('a suggestion gets an answer whose figures match the app, with links that open each record', async ({ page }) => {
  const late = (await api<Deal[]>(page, '/deals')).filter((deal) => deal.days_late > 0)
  expect(late.length).toBeGreaterThan(0)
  await openCopilot(page)
  await panel(page).getByRole('button', { name: 'Which deals are late?' }).click()
  await expect(conversation(page)).toContainText(`${late.length} deals are late`)
  const links = conversation(page).getByRole('link')
  await expect(links).toHaveCount(late.length)
  await expect(links).toHaveText(late.map((deal) => deal.name))

  await links.first().click()
  await expect(page).toHaveURL(`/deals/${late[0]!.id}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(late[0]!.name)
  await expect(panel(page)).toBeVisible()
})

test('a change shows as a card, changes nothing until Confirm, then shows in the app', async ({ page }) => {
  const deal = await proposalDeal(page)
  await openCopilot(page, `/deals/${deal.id}`)
  const stage = page.getByRole('list', { name: 'Stage' }).locator('[aria-current=step]')
  await expect(stage).toHaveText('Proposal')

  await say(page, `Move ${deal.name} to Negotiation`)
  await expect(panel(page)).toContainText(`Move ${deal.name} from Proposal to Negotiation`)
  await expect(panel(page)).toContainText('Stage: Proposal → Negotiation')
  await expect(panel(page)).toContainText('Probability: 50% → 75%')
  expect((await api<Deal>(page, `/deals/${deal.id}`)).stage).toBe('proposal')

  await panel(page).getByRole('button', { name: 'Confirm' }).click()
  await expect(panel(page)).toContainText('Done')
  await expect(panel(page).getByRole('button', { name: 'Confirm' })).toHaveCount(0)
  // The open page shows it at once (K5).
  await expect(stage).toHaveText('Negotiation')
  expect(await api<Deal & { updated_by: { name: string } }>(page, `/deals/${deal.id}`)).toMatchObject({
    stage: 'negotiation',
    updated_by: { name: 'Alice Moreau' },
  })

  await page.getByRole('navigation').getByRole('link', { name: 'Pipeline' }).click()
  await expect(page.getByRole('region', { name: 'Negotiation', exact: true }).locator(`a[href="/deals/${deal.id}"]`)).toBeVisible()
})

test('Cancel leaves the deal as it was', async ({ page }) => {
  const deal = await proposalDeal(page)
  await openCopilot(page)
  await say(page, `Move ${deal.name} to Won`)
  await panel(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(panel(page)).toContainText('Cancelled')
  await expect(panel(page).getByRole('button', { name: 'Confirm' })).toHaveCount(0)
  expect((await api<Deal>(page, `/deals/${deal.id}`)).stage).toBe('proposal')
})

test('moving every deal to Lost, or deleting one, is refused and changes nothing', async ({ page }) => {
  const before = await api<Deal[]>(page, '/deals')
  await openCopilot(page)
  for (const request of ['Move every deal to Lost', 'Delete Upland Water']) {
    await say(page, request)
    await expect(conversation(page).getByText("I can't do that.")).toHaveCount(request.startsWith('Move') ? 1 : 2)
  }
  await expect(conversation(page)).toContainText('one record at a time')
  await expect(panel(page).getByRole('button', { name: 'Confirm' })).toHaveCount(0)
  expect(await api<Deal[]>(page, '/deals')).toEqual(before)
})

test("OpenRouter's refusals each show their own message", async ({ page }) => {
  await openCopilot(page)
  await say(page, 'Is the free limit reached?')
  await expect(conversation(page)).toContainText(
    "OpenRouter's free limit has been reached. Try again later, or add credits to your OpenRouter account.",
  )
  await say(page, 'Is the key right?')
  await expect(conversation(page)).toContainText('OpenRouter refused the key. Check OPENROUTER_API_KEY.')
  await say(page, 'Which model is it?')
  await expect(conversation(page)).toContainText("The model made-up/model can't be used")
  await expect(conversation(page)).toContainText('Check OPENROUTER_MODEL.')
})

test.describe('with no key or model', () => {
  const ports = { web: 5279, api: 8109 }
  const env = {
    ...process.env,
    ACCOUNTABLE_DB: path.join(path.dirname(DATABASE), 'no-copilot', 'accountable.db'),
    ACCOUNTABLE_TODAY: TODAY,
    ACCOUNTABLE_WEB_PORT: String(ports.web),
    ACCOUNTABLE_API_PORT: String(ports.api),
    ACCOUNTABLE_VITE_CACHE: path.join(ROOT, 'node_modules', '.vite-tests-no-copilot'),
    OPENROUTER_API_KEY: '',
    OPENROUTER_MODEL: '',
  }
  let backend: ChildProcess
  let frontend: ChildProcess

  test.beforeAll(async () => {
    backend = startBackend(ports.api, { env }) as ChildProcess
    expect(await waitFor(`http://127.0.0.1:${ports.api}/api/health`, backend)).toBe(true)
    frontend = startFrontend({ env }) as ChildProcess
    expect(await waitFor(`http://127.0.0.1:${ports.web}/`, frontend)).toBe(true)
  })
  test.afterAll(async () => {
    await stop(frontend)
    await stop(backend)
  })

  test('the panel names both missing settings, and the rest of the app works', async ({ page }) => {
    await signInAs(page, 'Alice', ports.api)
    await openCopilot(page, `http://localhost:${ports.web}/deals`)
    await say(page, 'Which deals are late?')
    await expect(conversation(page)).toContainText(
      "The copilot isn't set up: OPENROUTER_API_KEY and OPENROUTER_MODEL are missing. Add them to .env and start the app again.",
    )
    await expect(page.getByRole('status')).toHaveText('96 deals')
  })
})
