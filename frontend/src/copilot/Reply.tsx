import type { ReactNode } from 'react'
import { Link } from 'react-router'

// Only links to a record's page become links (K4). Any other link, and any HTML, stays text, which React escapes.
const RECORD = /^\/(organizations|contacts|deals)\/\d+$/
const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(\$[\d,]+(?:\.\d+)?|\b\d+(?:\.\d+)?%)/g
const ITEM = /^\s*(?:[-*]|\d+\.)\s+/

/** The copilot's text: paragraphs, "- " lists, **bold**, record links, and figures in the mono font. */
export function Reply({ text }: { text: string }) {
  return <div className="flex flex-col gap-2">{blocks(text)}</div>
}

function blocks(text: string): ReactNode[] {
  const found: ReactNode[] = []
  let items: string[] = []
  const endList = () => {
    if (items.length === 0) return
    found.push(
      <ul key={found.length} className="flex list-disc flex-col gap-1 pl-5">
        {items.map((item, index) => (
          <li key={index}>{inline(item)}</li>
        ))}
      </ul>,
    )
    items = []
  }
  for (const line of text.split('\n')) {
    if (ITEM.test(line)) {
      items.push(line.replace(ITEM, ''))
      continue
    }
    endList()
    if (line.trim()) found.push(<p key={found.length}>{inline(line)}</p>)
  }
  endList()
  return found
}

function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = []
  let at = 0
  for (const match of text.matchAll(INLINE)) {
    parts.push(text.slice(at, match.index))
    const [, bold, label, address, figure] = match
    const key = match.index
    if (bold !== undefined) parts.push(<strong key={key}>{inline(bold)}</strong>)
    else if (label !== undefined)
      parts.push(
        RECORD.test(address!) ? (
          <Link key={key} to={address!} className="link">
            {label}
          </Link>
        ) : (
          label
        ),
      )
    else
      parts.push(
        <span key={key} className="num">
          {figure}
        </span>,
      )
    at = match.index + match[0].length
  }
  parts.push(text.slice(at))
  return parts.filter((part) => part !== '')
}
