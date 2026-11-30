import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const fake = vi.hoisted(() => ({ signIn: undefined as unknown }))

vi.mock('@supabase/auth-js', () => ({
  AuthClient: class {
    onAuthStateChange() {}
    getSession = async () => ({ data: { session: null } })
    signInWithPassword = (...args: unknown[]) => (fake.signIn as (...a: unknown[]) => unknown)(...args)
  },
}))

function addSettings() {
  const script = document.createElement('script')
  script.type = 'application/json'
  script.id = 'sign-in'
  script.textContent = '{"url":"https://project.supabase.example","publishableKey":"public-key"}'
  document.head.append(script)
}

async function show() {
  vi.resetModules()
  const { SignInScreen } = await import('./SignInScreen')
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SignInScreen />
    </QueryClientProvider>,
  )
}

beforeEach(() => localStorage.clear())
afterEach(() => document.getElementById('sign-in')?.remove())

test('with Supabase: the form and the line about getting an account, and no way to sign up or reset', async () => {
  addSettings()
  await show()
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  expect(screen.getByLabelText('Email')).toBeInTheDocument()
  expect(screen.getByLabelText('Password')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
  expect(screen.getByText('To get an account, ask whoever looks after Accountable for your team.')).toBeInTheDocument()
  expect(screen.queryByText(/sign up|forgot|reset/i)).toBeNull()
  expect(screen.queryByRole('link')).toBeNull()
})

test('a wrong password says so and keeps the email, and an unreachable Supabase can be tried again', async () => {
  addSettings()
  const user = userEvent.setup()
  await show()
  fake.signIn = async () => ({ error: { status: 400 } })
  await user.type(screen.getByLabelText('Email'), 'anna@firm.example')
  await user.type(screen.getByLabelText('Password'), 'nope')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByText('The email or password is wrong.')).toBeInTheDocument()
  expect(screen.getByLabelText('Email')).toHaveValue('anna@firm.example')

  fake.signIn = async () => {
    throw new TypeError('Failed to fetch')
  }
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByText(/can't be reached/)).toBeInTheDocument()
  fake.signIn = async () => ({ error: null })
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(screen.queryByText(/can't be reached/)).toBeNull())
})

test('with a local file: lists the teammates, and choosing one signs in', async () => {
  const user = userEvent.setup()
  const fetched = vi.fn(async (path: string, options?: { method?: string }) =>
    path === '/api/teammates'
      ? Response.json([
          { id: 'alice', name: 'Alice Moreau', initials: 'AM' },
          { id: 'ben', name: 'Ben Carter', initials: 'BC' },
        ])
      : Response.json({ token: 'teammate:ben', method: options?.method }),
  )
  vi.stubGlobal('fetch', fetched)
  await show()
  expect(screen.queryByLabelText('Password')).toBeNull()
  await user.click(await screen.findByRole('button', { name: /Ben Carter/ }))
  await waitFor(() => expect(localStorage.getItem('accountable-teammate')).toBe('teammate:ben'))
  expect(fetched).toHaveBeenCalledWith('/api/teammates/ben/sign-in', expect.objectContaining({ method: 'POST' }))
})
