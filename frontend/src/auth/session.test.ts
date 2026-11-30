import { afterEach, beforeEach, expect, test, vi } from 'vitest'

type Listener = (event: string, session: unknown) => void

/** A stand-in for Supabase's auth client, which the test drives like another tab would. */
const fake = vi.hoisted(() => ({
  created: 0,
  listener: undefined as unknown,
  session: null as { access_token: string } | null,
  signOut: undefined as unknown,
}))

vi.mock('@supabase/auth-js', () => ({
  AuthClient: class {
    constructor() {
      fake.created += 1
    }
    onAuthStateChange(listener: Listener) {
      fake.listener = listener
    }
    getSession = async () => ({ data: { session: fake.session } })
    signOut = async () => {
      fake.session = null
      ;(fake.listener as Listener)('SIGNED_OUT', null)
    }
  },
}))

const SETTINGS = '{"url":"https://project.supabase.example","publishableKey":"public-key"}'

function addSettings() {
  const script = document.createElement('script')
  script.type = 'application/json'
  script.id = 'sign-in'
  script.textContent = SETTINGS
  document.head.append(script)
}

async function load() {
  vi.resetModules()
  return { session: await import('./session'), client: await import('../shared/client') }
}

beforeEach(() => {
  fake.created = 0
  fake.session = null
  localStorage.clear()
})

afterEach(() => document.getElementById('sign-in')?.remove())

test('every request sends the token, and a 401 ends the session', async () => {
  addSettings()
  fake.session = { access_token: 'the-token' }
  const { session, client } = await load()
  await vi.waitFor(() => expect(session.now()).toBe('signedIn'))
  const seen = vi.fn(async () => Response.json({ message: 'Sign in to continue.', fields: {} }, { status: 401 }))
  vi.stubGlobal('fetch', seen)
  const error = await client.get('/deals').catch((problem: unknown) => problem)
  expect(seen).toHaveBeenCalledWith('/api/deals', { method: 'GET', headers: { Authorization: 'Bearer the-token' } })
  expect(error).toMatchObject({ kind: 'signedOut' })
  await vi.waitFor(() => expect(session.now()).toBe('signedOut'))
})

test('signing out in one tab ends the session in another', async () => {
  addSettings()
  fake.session = { access_token: 'the-token' }
  const { session } = await load()
  await vi.waitFor(() => expect(session.now()).toBe('signedIn'))
  ;(fake.listener as Listener)('SIGNED_OUT', null) // What the other tab's sign-out sends this one.
  expect(session.now()).toBe('signedOut')
})

test('with a local file, a teammate signed out in another tab ends the session here', async () => {
  localStorage.setItem('accountable-teammate', 'teammate:alice')
  const { session } = await load()
  expect(session.now()).toBe('signedIn')
  localStorage.removeItem('accountable-teammate')
  window.dispatchEvent(new StorageEvent('storage', { key: 'accountable-teammate' }))
  expect(session.now()).toBe('signedOut')
})

test('with no settings in the page, it is the teammates and the Supabase client is never created', async () => {
  const { session } = await load()
  expect(session.usesSupabase).toBe(false)
  expect(session.now()).toBe('signedOut')
  expect(await session.token()).toBeNull()
  expect(fake.created).toBe(0)
})
