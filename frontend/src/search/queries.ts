import { queryOptions } from '@tanstack/react-query'
import { get } from '../shared/client'

export type SearchResult = { id: number; name: string; detail: string | null }
export type SearchGroup = { count: number; results: SearchResult[] }
export type SearchResults = { organizations: SearchGroup; contacts: SearchGroup; deals: SearchGroup }

/** Each text is its own query, so what shows is only ever the answer for the latest text (F2). */
export const searchQuery = (text: string) => {
  const trimmed = text.trim()
  return queryOptions({
    queryKey: ['search', trimmed],
    queryFn: () => get<SearchResults>(`/search?q=${encodeURIComponent(trimmed)}`),
    enabled: trimmed !== '',
  })
}
