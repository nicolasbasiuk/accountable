import { queryOptions, useMutation } from '@tanstack/react-query'
import { get, post } from '../shared/client'
import { signInAsTeammate } from './session'

export type Me = { name: string; initials: string; email: string }
export type Teammate = { id: string; name: string; initials: string }

export const meQuery = queryOptions({ queryKey: ['me'], queryFn: () => get<Me>('/me') })

export const teammatesQuery = queryOptions({
  queryKey: ['teammates'],
  queryFn: () => get<Teammate[]>('/teammates'),
})

/** Signs in as a made-up teammate, with a local file only (U8). */
export const useSignInAsTeammate = () =>
  useMutation({
    mutationFn: (id: string) => post<{ token: string }>(`/teammates/${id}/sign-in`, {}),
    onSuccess: ({ token }) => signInAsTeammate(token),
  })
