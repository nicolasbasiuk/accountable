import { useQueryClient } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { clearConversation } from '../copilot/conversation'
import { closeAllMessages } from '../shared/messageStore'
import { SignInScreen } from './SignInScreen'
import { useSession } from './session'

/** The sign-in screen until you're signed in, then the app. When the session ends, nothing stays behind (U1, U4). */
export function SignedIn({ children }: { children: ReactNode }) {
  const session = useSession()
  const client = useQueryClient()
  useEffect(() => {
    if (session !== 'signedOut') return
    void client.cancelQueries()
    client.clear()
    closeAllMessages()
    clearConversation()
  }, [session, client])
  if (session === 'loading') return null
  return session === 'signedIn' ? children : <SignInScreen />
}
