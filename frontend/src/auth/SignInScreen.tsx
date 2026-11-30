import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Button } from '../shared/buttons'
import { TextField } from '../shared/fields'
import { explain } from '../shared/client'
import { ErrorState } from '../shared/states'
import { teammatesQuery, useSignInAsTeammate } from './queries'
import { signIn, usesSupabase } from './session'

/** The sign-in screen: no sidebar or top bar, one panel in the middle (U1, U2, U8). */
export function SignInScreen() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <title>Sign in - Accountable</title>
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <div className="flex items-center gap-2.5 text-[18px] leading-[26px] font-bold tracking-[-0.02em]">
          <Mark />
          Accountable
        </div>
        <section aria-label="Sign in" className="w-full rounded-panel bg-panel p-7">
          <h1 className="mb-5 text-2xl font-semibold tracking-[-0.02em]">Sign in</h1>
          {usesSupabase ? <PasswordForm /> : <Teammates />}
        </section>
      </div>
    </main>
  )
}

function PasswordForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<'wrong' | 'unreachable' | null>(null)
  const [working, setWorking] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWorking(true)
    setProblem(await signIn(email.trim(), password))
    setWorking(false)
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      <TextField
        label="Email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
        error={problem === 'wrong' ? 'The email or password is wrong.' : undefined}
      />
      {problem === 'unreachable' && (
        <p role="alert" className="text-sm font-medium text-coral-text">
          Sign-in can't be reached. Check the internet connection, then try again.
        </p>
      )}
      <Button type="submit" look="main" disabled={working}>
        {problem === 'unreachable' ? 'Try again' : 'Sign in'}
      </Button>
      <p className="text-sm text-muted">To get an account, ask whoever looks after Accountable for your team.</p>
    </form>
  )
}

function Teammates() {
  const teammates = useQuery(teammatesQuery)
  const signInAs = useSignInAsTeammate()
  if (teammates.error) return <ErrorState error={teammates.error} />
  return (
    <div className="flex flex-col gap-2">
      {teammates.data?.map((teammate) => (
        <button
          key={teammate.id}
          type="button"
          disabled={signInAs.isPending}
          onClick={() => signInAs.mutate(teammate.id)}
          className="flex cursor-pointer items-center gap-3 rounded-control bg-wash px-3 py-2.5 text-left font-medium hover:bg-hair disabled:cursor-default disabled:opacity-60"
        >
          <span
            aria-hidden
            className="grid size-8 place-items-center rounded-full bg-sea-green text-sm font-semibold text-midnight"
          >
            {teammate.initials}
          </span>
          {teammate.name}
        </button>
      ))}
      {signInAs.error && <p className="text-sm font-medium text-coral-text">{explain(signInAs.error)}</p>}
    </div>
  )
}

function Mark() {
  return (
    <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true">
      <rect width="26" height="6" rx="3" className="fill-sea-green" />
      <rect x="4" y="8" width="18" height="6" rx="3" className="fill-marigold" />
      <rect x="8" y="16" width="10" height="6" rx="3" className="fill-coral" />
    </svg>
  )
}
