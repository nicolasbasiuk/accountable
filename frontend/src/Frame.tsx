import { LayoutDashboard, Users } from 'lucide-react'
import { useRef, type RefObject } from 'react'
import { NavLink, Outlet, ScrollRestoration } from 'react-router'
import { CopilotButton } from './copilot/CopilotButton'
import { CopilotPanel } from './copilot/CopilotPanel'
import { DealsIcon, OrganizationsIcon, PipelineIcon } from './icons'
import { UserMenu } from './menu/UserMenu'
import { SearchBox } from './search/SearchBox'
import { useCurrentConfig } from './shared/config'
import { Messages } from './shared/Messages'
import { GUTTERS } from './shared/panels'
import { ErrorState, OutOfDate } from './shared/states'

const SECTIONS = [
  { path: '/', name: 'Dashboard', Icon: LayoutDashboard },
  { path: '/organizations', name: 'Organizations', Icon: OrganizationsIcon },
  { path: '/contacts', name: 'Contacts', Icon: Users },
  { path: '/deals', name: 'Deals', Icon: DealsIcon },
  { path: '/pipeline', name: 'Pipeline', Icon: PipelineIcon },
]

export function Frame() {
  const config = useCurrentConfig()
  const copilotButton = useRef<HTMLButtonElement>(null)
  return (
    <Messages>
      <div className="grid min-h-screen grid-cols-[208px_minmax(0,1fr)]">
        <aside className="sticky top-0 flex h-screen flex-col px-3.5 py-7.5">
          <div className="flex items-center gap-2.5 px-3 pb-7 text-[18px] leading-[26px] font-bold tracking-[-0.02em]">
            <Mark />
            Accountable
          </div>
          <nav aria-label="Sections" className="flex flex-col gap-0.5">
            {SECTIONS.map(({ path, name, Icon }) => (
              <NavLink
                key={path}
                to={path}
                end={path === '/'}
                className="flex items-center gap-3 rounded-control px-3 py-2.5 font-medium text-muted hover:text-ink aria-[current=page]:bg-panel aria-[current=page]:font-semibold aria-[current=page]:text-ink"
              >
                <Icon size={18} aria-hidden />
                {name}
              </NavLink>
            ))}
          </nav>
        </aside>
        <div className="min-w-0">
          <TopBar copilotButton={copilotButton} />
          {config.data && <OutOfDate />}
          {config.data ? <Outlet /> : config.error && <ErrorState error={config.error} />}
        </div>
      </div>
      <CopilotPanel button={copilotButton} />
      <ScrollRestoration />
    </Messages>
  )
}

/** Over every page, in the page's own color with no line under it, so the page scrolls under it unseen (G1, Look). */
function TopBar({ copilotButton }: { copilotButton: RefObject<HTMLButtonElement | null> }) {
  return (
    // The controls have their own row: the menu and the search results open in the bar after it, and mustn't shift them.
    // Above the tables' sticky headers (z-10), since the popups open inside the bar. Below the dialogs (z-30).
    <div role="banner" className={`sticky top-0 z-20 h-top-bar bg-page ${GUTTERS}`}>
      <div className="flex h-full items-center justify-between gap-6">
        <SearchBox />
        <div className="flex items-center gap-3">
          <CopilotButton ref={copilotButton} />
          <UserMenu />
        </div>
      </div>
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
