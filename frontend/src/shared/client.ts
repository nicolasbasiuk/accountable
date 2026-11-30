// Requests to the server, and what can go wrong with one.
import { ended, token } from '../auth/session'

export type Fields = Record<string, string>

type Kind = 'unreachable' | 'signedOut' | 'notFound' | 'conflict' | 'invalid' | 'failed'

export class ApiError extends Error {
  readonly kind: Kind
  readonly fields: Fields

  constructor(kind: Kind, message: string, fields: Fields = {}) {
    super(message)
    this.kind = kind
    this.fields = fields
  }
}

const KINDS: Record<number, Kind> = { 401: 'signedOut', 404: 'notFound', 409: 'conflict', 422: 'invalid' }

async function request<T>(method: string, path: string, body?: object): Promise<T> {
  let status: number
  let answer: unknown
  try {
    const headers: Record<string, string> = {}
    const signedIn = await token()
    if (signedIn) headers.Authorization = `Bearer ${signedIn}`
    if (body) headers['Content-Type'] = 'application/json'
    const response = await fetch(`/api${path}`, {
      method,
      ...(body && { body: JSON.stringify(body) }),
      ...(Object.keys(headers).length > 0 && { headers }),
    })
    status = response.status
    // With the server down, Vite answers in plain text, so not being JSON means the same.
    answer = await response.json()
  } catch {
    throw new ApiError('unreachable', "The server can't be reached.")
  }
  if (status < 400) return answer as T
  if (status === 401) ended()
  const { message, fields } = answer as { message?: string; fields?: Fields }
  throw new ApiError(KINDS[status] ?? 'failed', message ?? 'Something went wrong on the server.', fields)
}

export const get = <T>(path: string) => request<T>('GET', path)
export const post = <T = { id: number }>(path: string, body: object) => request<T>('POST', path, body)
export const patch = (path: string, body: object) => request<{ id: number }>('PATCH', path, body)
export const remove = (path: string) => request<{ id: number }>('DELETE', path)

/** What to tell the person when something couldn't be done. */
export function explain(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong.'
}

export const isNotFound = (error: unknown) => error instanceof ApiError && error.kind === 'notFound'
export const isConflict = (error: unknown) => error instanceof ApiError && error.kind === 'conflict'
