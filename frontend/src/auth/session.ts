// The one place that knows how you're signed in (U3, U4, U8).
// Against Supabase, its auth client keeps the session, renews it and shares it across tabs.
// With a local file, a teammate's token is kept in localStorage and shared through the storage event.
import { AuthClient } from '@supabase/auth-js'
import { useSyncExternalStore } from 'react'
import { readSettings } from './settings'

export type Session = 'loading' | 'signedIn' | 'signedOut'

const TEAMMATE_KEY = 'accountable-teammate'

const settings = readSettings()
// Created only against Supabase, so a local file never loads or contacts it (R2).
const supabase = settings
  ? new AuthClient({
      url: `${settings.url}/auth/v1`,
      headers: { apikey: settings.publishableKey },
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    })
  : null

const listeners = new Set<() => void>()
let session: Session = 'loading'

function set(next: Session) {
  if (next === session) return
  session = next
  listeners.forEach((listener) => listener())
}

function storedTeammate(): string | null {
  try {
    return localStorage.getItem(TEAMMATE_KEY)
  } catch {
    return null
  }
}

if (supabase) {
  supabase.onAuthStateChange((_event, current) => set(current ? 'signedIn' : 'signedOut'))
  void supabase.getSession().then(({ data }) => set(data.session ? 'signedIn' : 'signedOut'))
} else {
  set(storedTeammate() ? 'signedIn' : 'signedOut')
  window.addEventListener('storage', (event) => {
    if (event.key === TEAMMATE_KEY || event.key === null) set(storedTeammate() ? 'signedIn' : 'signedOut')
  })
}

/** The state now, for code that isn't a component. */
export const now = (): Session => session

export function useSession(): Session {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    () => session,
  )
}

/** Whether people sign in with Supabase's email and password, rather than as a teammate (U8). */
export const usesSupabase = supabase !== null

/** What to send as the token, or null when signed out. */
export async function token(): Promise<string | null> {
  if (!supabase) return storedTeammate()
  const { data } = await supabase.getSession()
  return data.session?.access_token ?? null
}

/** Signs in with Supabase. Returns what to tell the person if it didn't work (U2). */
export async function signIn(email: string, password: string): Promise<'wrong' | 'unreachable' | null> {
  if (!supabase) return 'unreachable'
  try {
    const { error } = await supabase.signInWithPassword({ email, password })
    if (!error) return null
    // Supabase says a network failure in a way that has no status.
    return error.status && error.status < 500 ? 'wrong' : 'unreachable'
  } catch {
    return 'unreachable'
  }
}

/** Keeps a made-up teammate's token, which the server gave (U8). */
export function signInAsTeammate(teammateToken: string): void {
  localStorage.setItem(TEAMMATE_KEY, teammateToken)
  set('signedIn')
}

/** Ends the session here and in every other tab (U4). */
export async function signOut(): Promise<void> {
  if (supabase) {
    set('signedOut')
    await supabase.signOut().catch(() => {})
  } else {
    try {
      localStorage.removeItem(TEAMMATE_KEY)
    } catch {
      // Nothing kept, so nothing to remove.
    }
    set('signedOut')
  }
}

/** The server refused the sign-in, so it has ended (U3). */
export function ended(): void {
  void signOut()
}
