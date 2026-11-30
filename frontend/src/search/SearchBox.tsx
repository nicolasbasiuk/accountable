// The search box in the top bar (F1 to F5).
import { Autocomplete } from '@base-ui/react/autocomplete'
import { useQuery } from '@tanstack/react-query'
import { CircleAlert, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../shared/buttons'
import { searchQuery, type SearchResults } from './queries'

const KINDS = [
  { key: 'organizations', label: 'Organizations', path: '/organizations' },
  { key: 'contacts', label: 'Contacts', path: '/contacts' },
  { key: 'deals', label: 'Deals', path: '/deals' },
] as const

type Item = { id: string; name: string; detail: string | null; to: string; showAll?: boolean }
type Section = { value: string; label: string; count: number; items: Item[] }

function sections(results: SearchResults, text: string): Section[] {
  return KINDS.filter(({ key }) => results[key].count > 0).map(({ key, label, path }) => {
    const { count, results: found } = results[key]
    const items: Item[] = found.map(({ id, name, detail }) => ({
      id: `${key}-${id}`,
      name,
      detail,
      to: `${path}/${id}`,
    }))
    if (count > found.length) {
      items.push({
        id: `${key}-all`,
        name: `Show all in ${label}`,
        detail: null,
        to: `${path}?search=${encodeURIComponent(text)}`,
        showAll: true,
      })
    }
    return { value: key, label, count, items }
  })
}

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform)
const dialogOpen = () => document.querySelector('[role="dialog"], [role="alertdialog"]') !== null

export function SearchBox() {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  // The list goes inside the top bar, so it's in the banner landmark.
  const [bar, setBar] = useState<HTMLElement | null>(null)
  const trimmed = text.trim()
  const search = useQuery(searchQuery(text))

  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      if (dialogOpen()) return
      event.preventDefault()
      input.current?.focus()
      input.current?.select()
    }
    window.addEventListener('keydown', focus)
    return () => window.removeEventListener('keydown', focus)
  }, [])

  const groups = search.data ? sections(search.data, trimmed) : []
  const total = groups.reduce((sum, { count }) => sum + count, 0)
  // The list is open from the first character, but only seen once there's an answer for the latest text.
  const answered = trimmed !== '' && (search.isSuccess || search.isError)

  function go(item: Item) {
    setText('')
    void navigate(item.to)
  }

  return (
    <Autocomplete.Root
      items={groups}
      mode="none"
      value={text}
      onValueChange={(next, details) => {
        const { reason } = details
        if (reason === 'item-press') return
        setText(next)
      }}
      openOnInputClick
      onOpenChange={setOpen}
      itemToStringValue={(item) => item.name}
    >
      <div
        ref={(wrapper) => setBar(wrapper?.closest<HTMLElement>('[role=banner]') ?? null)}
        className="relative w-90 max-w-full"
      >
        <Search
          size={18}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
        />
        <Autocomplete.Input
          ref={input}
          aria-label="Search organizations, contacts and deals"
          aria-expanded={open && answered}
          placeholder="Search organizations, contacts and deals"
          className="h-11 w-full truncate rounded-control bg-panel pr-3 pl-10 placeholder:text-muted"
        />
        {text === '' && (
          <kbd
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-xs text-muted"
          >
            {isMac() ? '⌘K' : 'Ctrl K'}
          </kbd>
        )}
      </div>
      <Autocomplete.Portal container={bar ?? undefined}>
        <Autocomplete.Positioner sideOffset={6} align="start" className="z-20 outline-none">
          <Autocomplete.Popup
            className={`${answered ? '' : 'hidden '}max-h-[min(32rem,70vh)] w-(--anchor-width) overflow-y-auto rounded-control bg-raised py-2 shadow-lifted`}
          >
            <Autocomplete.Status className="sr-only">
              {search.isSuccess && `${total} ${total === 1 ? 'result' : 'results'}`}
            </Autocomplete.Status>
            {search.isError && (
              <div role="alert" className="flex items-center gap-3 px-4 py-3">
                <CircleAlert size={18} aria-hidden className="flex-none text-raspberry" />
                <p className="flex-1">The search failed.</p>
                <Button onClick={() => void search.refetch()}>Try again</Button>
              </div>
            )}
            {search.isSuccess && total === 0 && <p className="px-4 py-3 text-muted">Nothing matches “{trimmed}”.</p>}
            <Autocomplete.List>
              {(section: Section) => (
                <Autocomplete.Group key={section.value} items={section.items} className="py-1">
                  <Autocomplete.GroupLabel className="flex items-baseline justify-between px-4 py-1.5 text-xs font-semibold text-muted">
                    {section.label}
                    <span className="font-mono">{section.count}</span>
                  </Autocomplete.GroupLabel>
                  <Autocomplete.Collection>
                    {(item: Item) => (
                      <Autocomplete.Item
                        key={item.id}
                        value={item}
                        onClick={() => go(item)}
                        className="mx-2 flex cursor-pointer flex-col rounded-tag px-2 py-1.5 data-highlighted:bg-wash"
                      >
                        {item.showAll ? (
                          <span className="font-semibold underline">{item.name}</span>
                        ) : (
                          <>
                            <span className="truncate font-medium">{item.name}</span>
                            {item.detail && <span className="truncate text-sm text-muted">{item.detail}</span>}
                          </>
                        )}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.Collection>
                </Autocomplete.Group>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}
