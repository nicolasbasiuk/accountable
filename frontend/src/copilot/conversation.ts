// The copilot's conversation, in memory only: kept while moving between pages, gone after a refresh (K2).
import { useSyncExternalStore } from 'react'
import { explain } from '../shared/client'
import { chat, type Change, type ChatMessage, type Problem } from './queries'

export type CardState = 'waiting' | 'saving' | 'done' | 'cancelled'
export type Card = { change: Change; state: CardState; address?: string }

export type Entry =
  | { id: number; role: 'user'; text: string }
  | { id: number; role: 'assistant'; text: string; card?: Card }
  | { id: number; role: 'problem'; problem: Problem }

export type Conversation = { open: boolean; entries: Entry[]; thinking: boolean }

/** The server takes this many messages at most. */
const SENT = 40

const EMPTY: Conversation = { open: false, entries: [], thinking: false }

let state = EMPTY
let nextId = 1
// Each chat started counts up, so an answer to a chat that's been cleared is dropped.
let chatNumber = 0
const listeners = new Set<() => void>()

function update(next: Partial<Conversation>) {
  state = { ...state, ...next }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useConversation = () => useSyncExternalStore(subscribe, () => state)

export const setOpen = (open: boolean) => update({ open })

/** Sends a message. While the copilot is answering, or a change is saving, it waits, so nothing is sent (K4, K5). */
export function send(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed || state.thinking || isSaving()) return false
  // Only the latest card can be confirmed: a new message cancels one still waiting (K5).
  const entries = state.entries.map((entry) => (isWaiting(entry) ? withCard(entry, 'cancelled') : entry))
  update({ entries: [...entries, { id: nextId++, role: 'user', text: trimmed }] })
  void ask()
  return true
}

/** Asks again after a problem, with the same message (K8). */
export function tryAgain(problemId: number) {
  if (state.thinking) return
  update({ entries: state.entries.filter((entry) => entry.id !== problemId) })
  void ask()
}

/** Marks the card's change as saving, saved with the page that shows it, cancelled, or waiting again if saving failed. */
export function decide(entryId: number, decision: CardState, address?: string) {
  update({
    entries: state.entries.map((entry) =>
      entry.id === entryId && (isWaiting(entry) || isSavingEntry(entry)) ? withCard(entry, decision, address) : entry,
    ),
  })
}

/** Empties the conversation, which cancels a change still waiting, since it's gone (K2). */
export function newChat() {
  if (isSaving()) return
  chatNumber++
  update({ entries: [], thinking: false })
}

/** When the session ends, nothing of the conversation stays (U4). */
export function clearConversation() {
  chatNumber++
  update(EMPTY)
}

async function ask() {
  const asked = chatNumber
  update({ thinking: true })
  let entry: Entry
  try {
    const answer = await chat(history(state.entries))
    entry = answer.problem
      ? { id: nextId++, role: 'problem', problem: answer.problem }
      : {
          id: nextId++,
          role: 'assistant',
          text: answer.reply ?? '',
          ...(answer.change && { card: { change: answer.change, state: 'waiting' } }),
        }
  } catch (error) {
    entry = { id: nextId++, role: 'problem', problem: { cause: 'no_answer', message: explain(error) } }
  }
  if (asked !== chatNumber) return
  update({ entries: [...state.entries, entry], thinking: false })
}

/** What the model is sent: the messages, and what became of each card, so it knows on the next message. */
export function history(entries: Entry[]): ChatMessage[] {
  const messages: ChatMessage[] = []
  for (const entry of entries) {
    if (entry.role === 'user') messages.push({ role: 'user', content: entry.text })
    if (entry.role === 'assistant') messages.push({ role: 'assistant', content: withDecision(entry) })
  }
  return messages.slice(-SENT)
}

const DECISIONS: Record<CardState, string> = {
  waiting: 'The person has not confirmed it yet.',
  saving: 'The person confirmed it, and it is being saved.',
  done: 'The person confirmed it, and it was saved.',
  cancelled: 'It was cancelled, and nothing was saved.',
}

function withDecision(entry: Extract<Entry, { role: 'assistant' }>): string {
  if (!entry.card) return entry.text
  const proposed = `Proposed change: ${entry.card.change.action}. ${DECISIONS[entry.card.state]}`
  return entry.text ? `${entry.text}\n\n${proposed}` : proposed
}

function isWaiting(entry: Entry): entry is Extract<Entry, { role: 'assistant' }> {
  return entry.role === 'assistant' && entry.card?.state === 'waiting'
}

function isSavingEntry(entry: Entry): entry is Extract<Entry, { role: 'assistant' }> {
  return entry.role === 'assistant' && entry.card?.state === 'saving'
}

/** A change being saved can't be cancelled, so a new message or New chat waits for it (K5). */
const isSaving = () => state.entries.some(isSavingEntry)

function withCard(entry: Extract<Entry, { role: 'assistant' }>, decision: CardState, address?: string): Entry {
  return { ...entry, card: { ...entry.card!, state: decision, ...(address && { address }) } }
}
