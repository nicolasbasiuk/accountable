// Stands in for OpenRouter in the end-to-end tests, so they need no key and no internet (K10).
// Run with its port: node fake-openrouter.ts 8199. Its answer depends on the person's last message, and on the last tool result the copilot sent it.
import { createServer, type ServerResponse } from 'node:http'

type Message = { role: string; content: string }
type Found = { id: number; name: string; days_late?: number; address?: string }

const NOT_A_PERSON = /^(Result of |\w+ failed: )/

function answer(messages: Message[]): { status: number; text?: string } {
  const asked = [...messages].reverse().find((message) => message.role === 'user' && !NOT_A_PERSON.test(message.content))?.content ?? ''
  const last = messages.at(-1)?.content ?? ''
  const words = asked.toLowerCase()

  if (words.includes('limit')) return { status: 429 }
  if (words.includes('key')) return { status: 401 }
  if (words.includes('model')) return { status: 404 }
  // Asks for a change to two records, which the server refuses whole (K6).
  if (words.includes('every deal')) return said(tool('move_deal', { id: 1, stage: 'lost' }) + '\n' + tool('move_deal', { id: 2, stage: 'lost' }))
  if (words.includes('delete')) return said(tool('delete_deal', { id: 1 }))

  const move = /^move (.+) to (\w+)$/i.exec(asked.trim())
  if (move) {
    if (!last.startsWith('Result of search')) return said(tool('search', { text: move[1] }))
    const deal = found<{ deals: { results: Found[] } }>(last).deals.results[0]
    if (!deal) return said(`I couldn't find ${move[1]}.`)
    return said(`I'll move it.\n${tool('move_deal', { id: deal.id, stage: move[2]!.toLowerCase() })}`)
  }

  if (words.includes('late')) {
    if (!last.startsWith('Result of list_deals')) return said(tool('list_deals', {}))
    const late = found<Found[]>(last).filter((deal) => deal.days_late)
    return said(`${late.length} deals are late:\n${late.map((deal) => `- [${deal.name}](${deal.address}), ${deal.days_late} days`).join('\n')}`)
  }
  return said('I can help with your organizations, contacts, deals and follow-ups.')
}

const tool = (name: string, args: object) => JSON.stringify({ tool: name, arguments: args })
const said = (text: string) => ({ status: 200, text })
const found = <T>(result: string) => JSON.parse(result.slice(result.indexOf('\n') + 1)) as T

function reply(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
}

createServer((request, response) => {
  if (request.method !== 'POST') return reply(response, 200, { fake: 'openrouter' })
  let body = ''
  request.on('data', (chunk) => (body += chunk))
  request.on('end', () => {
    const sent = JSON.parse(body) as { model?: string; provider?: { data_collection?: string }; messages: Message[] }
    // Only what the copilot must send: a key, a model and the private providers only (K9).
    if (!request.headers.authorization?.startsWith('Bearer ') || !sent.model || sent.provider?.data_collection !== 'deny') {
      return reply(response, 500, { error: { code: 500, message: 'Not sent as OpenRouter wants.' } })
    }
    const { status, text } = answer(sent.messages)
    if (status !== 200) return reply(response, status, { error: { code: status, message: 'Refused.' } })
    reply(response, 200, { choices: [{ message: { role: 'assistant', content: text } }] })
  })
}).listen(Number(process.argv[2]), '127.0.0.1')
