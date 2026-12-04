import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef } from 'react'
import { createMemoryRouter, Link, Outlet } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { beforeEach, expect, test, vi } from 'vitest'
import { createQueryClient } from '../shared/queryClient'
import { clearConversation } from './conversation'
import { CopilotButton } from './CopilotButton'
import { CopilotPanel, GREETING, SUGGESTIONS } from './CopilotPanel'
import type { Change, ChatAnswer, ChatMessage } from './queries'

vi.mock('../auth/session', () => ({ token: async () => 'token', ended: vi.fn() }))

const MOVE: Change = {
  kind: 'move_deal',
  record_id: 12,
  values: { stage: 'negotiation' },
  action: 'Move Northwind renewal from Proposal to Negotiation',
  fields: [
    { label: 'Stage', old: 'Proposal', new: 'Negotiation', format: 'text' },
    { label: 'Probability', old: 50, new: 75, format: 'percent' },
    { label: 'Value', old: null, new: 82000, format: 'money' },
  ],
}

const answer = (partial: Partial<ChatAnswer>): ChatAnswer => ({ reply: null, change: null, problem: null, ...partial })

type Server = {
  chats: ChatMessage[][]
  confirms: object[]
  answers: (ChatAnswer | Promise<ChatAnswer>)[]
  confirmStatus: number
  confirmHeld?: Promise<void>
}
let server: Server

beforeEach(() => {
  clearConversation()
  server = { chats: [], confirms: [], answers: [], confirmStatus: 200 }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}'))
      if (path === '/api/copilot/chat') {
        server.chats.push(body.messages)
        return Response.json(await server.answers.shift())
      }
      if (path === '/api/copilot/confirm') {
        server.confirms.push(body)
        await server.confirmHeld
        if (server.confirmStatus !== 200)
          return Response.json({ message: 'This record doesn’t exist.' }, { status: 404 })
        return Response.json({ kind: body.kind, id: 12, address: '/deals/12' })
      }
      return Response.json({})
    }),
  )
})

function Harness() {
  const button = useRef<HTMLButtonElement>(null)
  return (
    <>
      <CopilotButton ref={button} />
      <CopilotPanel button={button} />
      <Link to="/other">Other page</Link>
      <Outlet />
    </>
  )
}

function show() {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <Harness />,
        children: [
          { path: 'other', element: <p>Other</p> },
          { path: 'deals/:id', element: <p>Deal page</p> },
        ],
      },
    ],
    { initialEntries: ['/'] },
  )
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

const copilotButton = () => screen.getByRole('button', { name: 'Copilot' })
const panel = () => screen.getByRole('complementary', { name: 'Copilot' })
const box = () => screen.getByRole('textbox', { name: 'Message' })

async function openPanel() {
  const user = userEvent.setup()
  show()
  await user.click(copilotButton())
  return user
}

test('the button opens the panel with the cursor in the box, and Escape closes it and gives the focus back', async () => {
  const user = await openPanel()
  expect(copilotButton()).toHaveAttribute('aria-expanded', 'true')
  expect(box()).toHaveFocus()
  expect(within(panel()).getByText(GREETING)).toBeVisible()

  await user.keyboard('{Escape}')
  expect(screen.queryByRole('complementary')).toBeNull()
  expect(copilotButton()).toHaveFocus()
  expect(copilotButton()).toHaveAttribute('aria-expanded', 'false')

  await user.click(copilotButton())
  await user.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('complementary')).toBeNull()
  expect(copilotButton()).toHaveFocus()
})

test('a suggestion is sent, Thinking shows, then the answer', async () => {
  let reply!: (value: ChatAnswer) => void
  server.answers.push(new Promise((resolve) => (reply = resolve)))
  const user = await openPanel()
  await user.click(screen.getByRole('button', { name: SUGGESTIONS[0] }))
  expect(await screen.findByText('Thinking')).toBeVisible()
  expect(server.chats[0]).toEqual([{ role: 'user', content: 'Which deals are late?' }])

  await act(async () => reply(answer({ reply: 'One: [Northwind renewal](/deals/12).' })))
  expect(await screen.findByRole('link', { name: 'Northwind renewal' })).toHaveAttribute('href', '/deals/12')
  expect(screen.queryByText('Thinking')).toBeNull()
})

test('Enter sends, Shift+Enter starts a new line, and Send waits while the copilot answers', async () => {
  let reply!: (value: ChatAnswer) => void
  server.answers.push(new Promise((resolve) => (reply = resolve)), answer({ reply: 'Second.' }))
  const user = await openPanel()
  await user.type(box(), 'Line one{Shift>}{Enter}{/Shift}line two{Enter}')
  expect(server.chats[0]).toEqual([{ role: 'user', content: 'Line one\nline two' }])
  expect(box()).toHaveValue('')

  await user.type(box(), 'Next{Enter}')
  expect(server.chats).toHaveLength(1)
  expect(box()).toHaveValue('Next')

  await act(async () => reply(answer({ reply: 'First.' })))
  await screen.findByText('First.')
  await user.type(box(), '{Enter}')
  await screen.findByText('Second.')
  expect(server.chats[1]).toEqual([
    { role: 'user', content: 'Line one\nline two' },
    { role: 'assistant', content: 'First.' },
    { role: 'user', content: 'Next' },
  ])
})

test('a change shows as a card, and Confirm saves it, then says Done with a link', async () => {
  server.answers.push(answer({ reply: 'Here it is.', change: MOVE }), answer({ reply: 'Ok.' }))
  const user = await openPanel()
  await user.type(box(), 'Move Northwind to Negotiation{Enter}')
  expect(await screen.findByText(MOVE.action)).toBeVisible()
  expect(screen.getByText(/Stage:/)).toHaveTextContent('Stage: Proposal → Negotiation')
  expect(screen.getByText(/Probability:/)).toHaveTextContent('Probability: 50% → 75%')
  expect(screen.getByText(/Value:/)).toHaveTextContent('Value: $82,000')
  expect(server.confirms).toEqual([])

  await user.click(screen.getByRole('button', { name: 'Confirm' }))
  expect(await screen.findByText(/Done/)).toBeVisible()
  expect(server.confirms).toEqual([{ kind: 'move_deal', record_id: 12, values: { stage: 'negotiation' } }])
  expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull()
  await user.click(screen.getByRole('link', { name: 'Open the record' }))
  expect(await screen.findByText('Deal page')).toBeVisible()

  await user.type(box(), 'Thanks{Enter}')
  await screen.findByText('Ok.')
  expect(server.chats[1]![1]!.content).toContain('The person confirmed it, and it was saved.')
})

test('Cancel saves nothing and says Cancelled', async () => {
  server.answers.push(answer({ change: MOVE }))
  const user = await openPanel()
  await user.type(box(), 'Move it{Enter}')
  await user.click(await screen.findByRole('button', { name: 'Cancel' }))
  expect(screen.getByText('Cancelled')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull()
  expect(server.confirms).toEqual([])
})

test('only the latest card can be confirmed: another message cancels the one waiting', async () => {
  server.answers.push(answer({ change: MOVE }), answer({ reply: 'Something else.' }))
  const user = await openPanel()
  await user.type(box(), 'Move it{Enter}')
  await screen.findByRole('button', { name: 'Confirm' })
  await user.type(box(), 'Never mind{Enter}')
  await screen.findByText('Something else.')
  expect(screen.getByText('Cancelled')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull()
  expect(server.chats[1]![1]!.content).toContain('It was cancelled, and nothing was saved.')
})

test('while a confirmed change is saving, Send and New chat wait, so it is never shown as cancelled', async () => {
  let release!: () => void
  server.confirmHeld = new Promise((resolve) => (release = resolve))
  server.answers.push(answer({ change: MOVE }))
  const user = await openPanel()
  await user.type(box(), 'Move it{Enter}')
  await user.click(await screen.findByRole('button', { name: 'Confirm' }))
  await user.type(box(), 'Never mind{Enter}')
  await user.click(screen.getByRole('button', { name: 'New chat' }))
  expect(screen.queryByText('Cancelled')).toBeNull()
  expect(server.chats).toHaveLength(1)
  expect(box()).toHaveValue('Never mind')
  act(() => release())
  expect(await screen.findByText(/Done/)).toBeVisible()
  expect(screen.getByText('Move Northwind renewal from Proposal to Negotiation')).toBeVisible()
})

test('a change that fails to save says why, and can still be cancelled', async () => {
  server.confirmStatus = 404
  server.answers.push(answer({ change: MOVE }))
  const user = await openPanel()
  await user.type(box(), 'Move it{Enter}')
  await user.click(await screen.findByRole('button', { name: 'Confirm' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('This record doesn’t exist.')
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByText('Cancelled')).toBeVisible()
})

test.each([
  ['not_set_up', "The copilot isn't set up: OPENROUTER_API_KEY is missing. Add it to .env and start the app again."],
  [
    'free_limit',
    "OpenRouter's free limit has been reached. Try again later, or add credits to your OpenRouter account.",
  ],
  ['key_refused', 'OpenRouter refused the key. Check OPENROUTER_API_KEY.'],
  ['model_refused', "The model made/up can't be used. Check OPENROUTER_MODEL."],
] as const)('the %s problem shows its own message, with no Try again', async (cause, message) => {
  server.answers.push(answer({ problem: { cause, message } }))
  const user = await openPanel()
  await user.type(box(), 'Hi{Enter}')
  expect(await screen.findByText(message)).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
})

test('no answer offers Try again, which sends the same message, and the conversation is kept', async () => {
  server.answers.push(
    answer({ reply: 'Hello.' }),
    answer({ problem: { cause: 'no_answer', message: "The copilot couldn't answer." } }),
    answer({ reply: 'Two deals.' }),
  )
  const user = await openPanel()
  await user.type(box(), 'Hi{Enter}')
  await screen.findByText('Hello.')
  await user.type(box(), 'How many deals?{Enter}')
  await user.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByText('Two deals.')
  expect(screen.queryByText("The copilot couldn't answer.")).toBeNull()
  expect(server.chats[2]).toEqual(server.chats[1])
  expect(screen.getByText('Hello.')).toBeVisible()
})

test('the conversation is kept between pages, and New chat empties it', async () => {
  server.answers.push(answer({ reply: 'Hello.' }))
  const user = await openPanel()
  await user.type(box(), 'Hi{Enter}')
  await screen.findByText('Hello.')
  await user.click(screen.getByRole('link', { name: 'Other page' }))
  expect(await screen.findByText('Other')).toBeVisible()
  expect(screen.getByText('Hello.')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'New chat' }))
  expect(screen.queryByText('Hello.')).toBeNull()
  expect(screen.getByText(GREETING)).toBeVisible()
})

test('signing out clears the conversation and closes the panel', async () => {
  server.answers.push(answer({ reply: 'Hello.' }))
  const user = await openPanel()
  await user.type(box(), 'Hi{Enter}')
  await screen.findByText('Hello.')
  act(() => clearConversation())
  await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull())
  await user.click(copilotButton())
  expect(screen.queryByText('Hello.')).toBeNull()
})
