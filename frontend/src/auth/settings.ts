// Where to sign in. The server puts Supabase's address and the publishable key in the page (U2, U8).

export type SignInSettings = { url: string; publishableKey: string }

/** What the page says, or null with a local file, where the made-up teammates sign in instead (U8). */
export function readSettings(page: Document = document): SignInSettings | null {
  const script = page.getElementById('sign-in')
  if (!script?.textContent) return null
  const found = JSON.parse(script.textContent) as Partial<SignInSettings>
  return found.url && found.publishableKey ? { url: found.url, publishableKey: found.publishableKey } : null
}
