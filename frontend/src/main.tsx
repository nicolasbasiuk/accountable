import '@fontsource/instrument-sans/400.css'
import '@fontsource/instrument-sans/500.css'
import '@fontsource/instrument-sans/600.css'
import '@fontsource/instrument-sans/700.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'
import './styles.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { SignedIn } from './auth/SignedIn'
import { RouterProvider } from 'react-router/dom'
import { followTheme } from './mode'
import { createRouter } from './routes'
import { createQueryClient, refetchOnFocus } from './shared/queryClient'

refetchOnFocus()
followTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <SignedIn>
        <RouterProvider router={createRouter()} />
      </SignedIn>
    </QueryClientProvider>
  </StrictMode>,
)
