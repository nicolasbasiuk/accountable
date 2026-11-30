import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { expect, test, vi } from 'vitest'
import type { SearchGroup, SearchResults } from './queries'
import { SearchBox } from './SearchBox'

const none: SearchGroup = { count: 0, results: [] }
const some = (...names: string[]): SearchGroup => ({
  count: names.length,
  results: names.map((name, index) => ({ id: index + 1, name, detail: `About ${name}` })),
})
const found = (partial: Partial<SearchResults>): SearchResults => ({
  organizations: none,
  contacts: none,
  deals: none,
  ...partial,
})

type Answer = SearchResults | Error | Promise<SearchResults>
function server(answer: (text: string) => Answer) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      const result = await answer(new URL(path, 'http://x').searchParams.get('q') ?? '')
      if (result instanceof Error) return Response.json({ message: 'No.' }, { status: 500 })
      return Response.json(result)
    }),
  )
}

function show(extra?: React.ReactNode) {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <SearchBox />
            {extra}
          </QueryClientProvider>
        ),
      },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const box = () => screen.getByRole('combobox', { name: /Search organizations/ })

test('results show from the first character, and an older answer never replaces a newer one', async () => {
  let release!: (value: SearchResults) => void
  server((text) =>
    text === 'a' ? new Promise((resolve) => (release = resolve)) : found({ contacts: some('Ab Contact') }),
  )
  show()
  const user = userEvent.setup()
  await user.type(box(), 'a')
  await user.type(box(), 'b')
  expect(await screen.findByText('Ab Contact')).toBeInTheDocument()
  release(found({ organizations: some('Old Answer') }))
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(screen.queryByText('Old Answer')).not.toBeInTheDocument()
  expect(screen.getByText('Ab Contact')).toBeInTheDocument()
})

test('groups with counts, empty ones left out, and Show all opens the table with the text', async () => {
  server(() =>
    found({
      organizations: some('Acme One'),
      contacts: { count: 7, results: some('A1', 'A2', 'A3', 'A4', 'A5').results },
    }),
  )
  const router = show()
  const user = userEvent.setup()
  await user.type(box(), 'a c')
  expect(await screen.findByText('Organizations')).toBeInTheDocument()
  expect(screen.getByText('Contacts')).toBeInTheDocument()
  expect(screen.queryByText('Deals')).not.toBeInTheDocument()
  expect(screen.getByText('7')).toBeInTheDocument()
  await user.click(screen.getByText('Show all in Contacts'))
  expect(router.state.location.pathname).toBe('/contacts')
  expect(router.state.location.search).toBe('?search=a%20c')
  expect(box()).toHaveValue('')
})

test('nothing matches, and a failed search can be tried again', async () => {
  let fail = false
  server(() => (fail ? new Error('down') : found({})))
  show()
  const user = userEvent.setup()
  await user.type(box(), 'zzz')
  expect(await screen.findByText('Nothing matches “zzz”.')).toBeInTheDocument()
  fail = true
  await user.type(box(), 'y')
  expect(await screen.findByText('The search failed.')).toBeInTheDocument()
  fail = false
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Nothing matches “zzzy”.')).toBeInTheDocument()
})

test('arrows move, Enter opens, Escape closes then empties, and clicking elsewhere keeps the text', async () => {
  server(() => found({ organizations: some('Acme One', 'Acme Two') }))
  const router = show(<button>Elsewhere</button>)
  const user = userEvent.setup()
  await user.type(box(), 'acme')
  await screen.findByText('Acme One')
  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
  expect(router.state.location.pathname).toBe('/organizations/2')
  expect(box()).toHaveValue('')
  expect(screen.queryByText('Acme One')).not.toBeInTheDocument()

  await user.type(box(), 'acme')
  await screen.findByText('Acme One')
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByText('Acme One')).not.toBeInTheDocument())
  expect(box()).toHaveValue('acme')
  await user.keyboard('{Escape}')
  expect(box()).toHaveValue('')

  await user.type(box(), 'acme')
  await screen.findByText('Acme One')
  await user.click(screen.getByText('Elsewhere'))
  await waitFor(() => expect(screen.queryByText('Acme One')).not.toBeInTheDocument())
  expect(box()).toHaveValue('acme')
})

test('Ctrl+K and Command+K focus the box, except while a dialog is open', async () => {
  server(() => found({}))
  show()
  const user = userEvent.setup()
  await user.keyboard('{Control>}k{/Control}')
  expect(box()).toHaveFocus()
  box().blur()
  await user.keyboard('{Meta>}k{/Meta}')
  expect(box()).toHaveFocus()
  box().blur()
  const dialog = document.createElement('div')
  dialog.setAttribute('role', 'dialog')
  document.body.append(dialog)
  await user.keyboard('{Control>}k{/Control}')
  expect(box()).not.toHaveFocus()
  dialog.remove()
})
