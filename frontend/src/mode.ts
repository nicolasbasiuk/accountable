import { useSyncExternalStore } from 'react'

export type Mode = 'light' | 'dark' | 'system'

// The script at the top of index.html reads the same key, before the page is drawn.
const KEY = 'accountable-mode'
const DARK_DEVICE = '(prefers-color-scheme: dark)'

const listeners = new Set<() => void>()
// The choice while the browser refuses storage, so the menu still shows it until the page closes.
let unkept: Mode | null = null

/** The chosen mode: light unless dark or system was chosen, also when the browser refuses storage (G10). */
export function storedMode(): Mode {
  try {
    const stored = localStorage.getItem(KEY)
    return stored === 'dark' || stored === 'system' ? stored : 'light'
  } catch {
    return unkept ?? 'light'
  }
}

const deviceIsDark = () => window.matchMedia?.(DARK_DEVICE).matches ?? false

/** Light is the page without a mark, so it stays exactly as it was. */
function show(mode: Mode) {
  const dark = mode === 'dark' || (mode === 'system' && deviceIsDark())
  if (dark) document.documentElement.dataset.mode = 'dark'
  else delete document.documentElement.dataset.mode
  for (const listener of listeners) listener()
}

/** Shows the mode and keeps it. If the browser refuses storage, it's shown until the page closes. */
export function setMode(mode: Mode) {
  try {
    localStorage.setItem(KEY, mode)
    unkept = null
  } catch {
    unkept = mode
  }
  show(mode)
}

/** Switches when another tab does, or when the device does while System is chosen. Returns how to stop. */
export function followTheme(): () => void {
  const changed = (event: StorageEvent) => {
    // A null key means the storage was cleared.
    if (event.key === KEY || event.key === null) show(storedMode())
  }
  const device = window.matchMedia?.(DARK_DEVICE)
  const deviceChanged = () => show(storedMode())
  window.addEventListener('storage', changed)
  device?.addEventListener('change', deviceChanged)
  return () => {
    window.removeEventListener('storage', changed)
    device?.removeEventListener('change', deviceChanged)
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The chosen mode, which re-renders when it changes. */
export function useMode(): Mode {
  return useSyncExternalStore(subscribe, storedMode)
}
