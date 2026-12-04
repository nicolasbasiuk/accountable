import { Sparkles } from 'lucide-react'
import type { Ref } from 'react'
import { setOpen, useConversation } from './conversation'

export const PANEL_ID = 'copilot-panel'

/** In the top bar, left of your initials: opens and closes the copilot's panel (K1). */
export function CopilotButton({ ref }: { ref: Ref<HTMLButtonElement> }) {
  const { open } = useConversation()
  return (
    <button
      ref={ref}
      type="button"
      aria-label="Copilot"
      title="Copilot"
      aria-expanded={open}
      aria-controls={open ? PANEL_ID : undefined}
      onClick={() => setOpen(!open)}
      className={`grid size-8 flex-none cursor-pointer place-items-center rounded-full ${
        open ? 'bg-sea-green text-midnight hover:bg-sea-green-hover' : 'text-ink hover:bg-wash'
      }`}
    >
      <Sparkles size={18} aria-hidden />
    </button>
  )
}
