// The copilot's two requests. The key and the model stay on the server (K9).
import { post } from '../shared/client'

export type FieldFormat = 'text' | 'money' | 'percent' | 'date' | 'time'
export type ChangeField = {
  label: string
  old: string | number | null
  new: string | number | null
  format: FieldFormat
}

/** A change the copilot proposes, with what the card shows (K5). */
export type Change = {
  kind: string
  record_id: number | null
  values: Record<string, unknown>
  action: string
  fields: ChangeField[]
}

export type ProblemCause = 'not_set_up' | 'free_limit' | 'key_refused' | 'model_refused' | 'no_answer'
export type Problem = { cause: ProblemCause; message: string }

export type ChatMessage = { role: 'user' | 'assistant'; content: string }
export type ChatAnswer = { reply: string | null; change: Change | null; problem: Problem | null }
export type Saved = { kind: string; id: number; address: string }

/** The server keeps nothing between messages, so each one sends the conversation so far. */
export const chat = (messages: ChatMessage[]) => post<ChatAnswer>('/copilot/chat', { messages })

export const confirmChange = ({ kind, record_id, values }: Change) =>
  post<Saved>('/copilot/confirm', { kind, record_id, values })
