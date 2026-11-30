import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { UserMenu } from './UserMenu'

vi.mock('../auth/session', () => ({ signOut: vi.fn(), token: async () => 'token', ended: vi.fn() }))

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.mode
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ name: 'Anna Kowalska', initials: 'AK', email: 'anna@example.com' })),
  )
})

async function show() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UserMenu />
    </QueryClientProvider>,
  )
  return screen.findByRole('button', { name: 'Account menu, Anna Kowalska' })
}

test('a button with the initials opens your name and email, the three themes with the current one ticked, and Sign out', async () => {
  localStorage.setItem('accountable-mode', 'dark')
  const button = await show()
  expect(button).toHaveTextContent('AK')
  await userEvent.click(button)

  expect(await screen.findByText('Anna Kowalska')).toBeVisible()
  expect(screen.getByText('anna@example.com')).toBeVisible()
  expect(screen.getByRole('menuitemradio', { name: 'Light' })).toHaveAttribute('aria-checked', 'false')
  expect(screen.getByRole('menuitemradio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByRole('menuitemradio', { name: 'System' })).toHaveAttribute('aria-checked', 'false')
  expect(screen.getByRole('menuitem', { name: 'Sign out' })).toBeVisible()

  await userEvent.click(screen.getByRole('menuitemradio', { name: 'Light' }))
  expect(localStorage.getItem('accountable-mode')).toBe('light')
  expect(screen.getByRole('menuitemradio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true')
})

test('Enter, Space and Down open the menu, and Escape closes it and gives the focus back', async () => {
  const user = userEvent.setup()
  const button = await show()
  for (const key of ['{Enter}', ' ', '{ArrowDown}']) {
    button.focus()
    await user.keyboard(key)
    expect(await screen.findByRole('menu')).toBeVisible()
    await user.keyboard('{Escape}')
    await vi.waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(button).toHaveFocus()
  }
})
