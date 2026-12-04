import { SendHorizontal, SquarePen, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { IconButton, LinkButton } from '../shared/buttons'
import { ChangeCard } from './ChangeCard'
import { newChat, send, setOpen, tryAgain, useConversation, type Entry } from './conversation'
import { PANEL_ID } from './CopilotButton'
import { Reply } from './Reply'

export const GREETING =
  "Ask about your organizations, contacts, deals and follow-ups, or ask for a change. I'll check with you before changing anything."
export const SUGGESTIONS = ['Which deals are late?', 'What follow-ups are due this week?', 'How is the pipeline doing?']

const LONGEST = 4000

/** The copilot's panel, over the page on the right, which keeps its width (K1 to K4, Screens). */
export function CopilotPanel({ button }: { button: RefObject<HTMLButtonElement | null> }) {
  const { open, entries, thinking } = useConversation()
  if (!open) return null
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  return (
    // z-15: over the tables' sticky headers (z-10), under the top bar (z-20), whose menus open over the panel.
    <aside
      id={PANEL_ID}
      aria-label="Copilot"
      onKeyDown={(event) => {
        if (event.key === 'Escape') close()
      }}
      className="copilot-panel fixed top-top-bar right-4 z-15 flex h-[calc(var(--spacing-under-top-bar)-16px)] w-100 flex-col rounded-panel bg-panel shadow-lifted"
    >
      <div className="flex items-center gap-1 px-5 pt-4 pb-2">
        <h2 className="mr-auto text-lg font-semibold">Copilot</h2>
        <IconButton label="New chat" onClick={newChat}>
          <SquarePen size={18} aria-hidden />
        </IconButton>
        <IconButton label="Close" onClick={close}>
          <X size={18} aria-hidden />
        </IconButton>
      </div>
      <Messages entries={entries} thinking={thinking} />
      <MessageBox thinking={thinking} />
    </aside>
  )
}

function Messages({ entries, thinking }: { entries: Entry[]; thinking: boolean }) {
  const list = useRef<HTMLDivElement>(null)
  // The newest message stays in view.
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [entries, thinking])
  return (
    <div
      ref={list}
      role="log"
      aria-label="Conversation"
      className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-3"
    >
      {entries.length === 0 && <Start />}
      {entries.map((entry) => (
        <Message key={entry.id} entry={entry} />
      ))}
      {thinking && <p className="text-muted">Thinking</p>}
    </div>
  )
}

function Start() {
  return (
    <div className="flex flex-col items-start gap-3">
      <p>{GREETING}</p>
      {SUGGESTIONS.map((suggestion) => (
        <button
          key={suggestion}
          type="button"
          onClick={() => send(suggestion)}
          className="cursor-pointer rounded-control bg-page px-3 py-2 text-left font-medium hover:bg-wash"
        >
          {suggestion}
        </button>
      ))}
    </div>
  )
}

function Message({ entry }: { entry: Entry }) {
  if (entry.role === 'user') {
    return <p className="max-w-[85%] self-end rounded-block bg-page px-3.5 py-2 whitespace-pre-wrap">{entry.text}</p>
  }
  if (entry.role === 'problem') {
    return (
      <div className="flex flex-col items-start gap-1 text-sm text-coral-text">
        <p>{entry.problem.message}</p>
        {entry.problem.cause === 'no_answer' && <LinkButton onClick={() => tryAgain(entry.id)}>Try again</LinkButton>}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {entry.text && <Reply text={entry.text} />}
      {entry.card && <ChangeCard entryId={entry.id} card={entry.card} />}
    </div>
  )
}

function MessageBox({ thinking }: { thinking: boolean }) {
  const [text, setText] = useState('')
  const submit = () => {
    if (send(text)) setText('')
  }
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter starts a new line, and Enter that ends a composition (such as an accent) doesn't send.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    submit()
  }
  return (
    <form
      className="m-4 mt-2 flex items-end gap-2 rounded-control bg-page p-2"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <textarea
        // The cursor is in the box when the panel opens (K1).
        autoFocus
        aria-label="Message"
        placeholder="Ask the copilot"
        rows={2}
        maxLength={LONGEST}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2 py-1.5 [field-sizing:content] placeholder:text-muted"
      />
      <IconButton label="Send" type="submit" aria-disabled={thinking || !text.trim()} className="text-ink">
        <SendHorizontal size={18} aria-hidden />
      </IconButton>
    </form>
  )
}
