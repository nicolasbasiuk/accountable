import { Menu } from '@base-ui/react/menu'
import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { meQuery } from '../auth/queries'
import { signOut } from '../auth/session'
import { setMode, useMode, type Mode } from '../mode'
import { ITEM } from '../shared/fields'

const THEMES: { value: Mode; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

/** Your initials, which open your name and email, the theme and Sign out (U7). */
export function UserMenu() {
  const me = useQuery(meQuery).data
  const mode = useMode()
  // The menu opens inside the top bar, so a screen reader finds it within a landmark.
  const [bar, setBar] = useState<HTMLElement | null>(null)
  if (!me) return null
  return (
    <Menu.Root>
      <Menu.Trigger
        ref={(button: HTMLElement | null) => setBar(button?.closest<HTMLElement>('[role=banner]') ?? null)}
        className="relative flex size-8 flex-none cursor-pointer items-center justify-center rounded-full bg-sea-green text-sm font-semibold text-midnight hover:bg-sea-green-hover focus-visible:outline-2 focus-visible:outline-offset-2 after:absolute after:-inset-1 after:content-['']"
      >
        <span aria-hidden>{me.initials}</span>
        <span className="sr-only">Account menu, {me.name}</span>
      </Menu.Trigger>
      <Menu.Portal container={bar ?? undefined}>
        <Menu.Positioner align="end" sideOffset={8} className="z-40 outline-none">
          <Menu.Popup className="min-w-64 rounded-control bg-raised p-1.5 shadow-lifted outline-none transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0">
            <div className="px-2.5 py-2">
              <p className="font-semibold">{me.name}</p>
              <p className="text-sm text-muted">{me.email}</p>
            </div>
            <Menu.Group>
              <Menu.GroupLabel className="px-2.5 pt-2 pb-1 text-sm font-medium text-muted">Theme</Menu.GroupLabel>
              <Menu.RadioGroup value={mode} onValueChange={(value) => setMode(value as Mode)}>
                {THEMES.map(({ value, label }) => (
                  <Menu.RadioItem key={value} value={value} closeOnClick={false} className={`${ITEM} cursor-pointer`}>
                    <span className="size-4 flex-none">
                      <Menu.RadioItemIndicator>
                        <Check size={16} aria-hidden />
                      </Menu.RadioItemIndicator>
                    </span>
                    {label}
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Group>
            <Menu.Item className={`${ITEM} mt-1 cursor-pointer`} onClick={() => void signOut()}>
              Sign out
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
