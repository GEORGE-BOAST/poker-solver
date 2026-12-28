import { queryOptions } from '@tanstack/react-query'
import { getToken, signOut } from './auth'
import { getConfig } from './config'
import type { PreflopGame, PreflopRecord } from './preflop'
import type { HandsReport, LibrarySpot, SolvedRecord } from './types'

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (getConfig().auth) {
    const token = await getToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }
  const res = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(30_000) })
  if (res.status === 401 && getConfig().auth) {
    signOut()
    throw new Error('Signed out. Sign in again.')
  }
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error(body?.error ?? `Request failed (${res.status})`)
  return body as T
}

export const libraryQuery = queryOptions({
  queryKey: ['library'],
  queryFn: () => getJson<LibrarySpot[]>('/api/library'),
})

export const recordQuery = (spot: string, board: string) =>
  queryOptions({
    queryKey: ['record', spot, board],
    queryFn: () => getJson<SolvedRecord>(`/api/record?spot=${spot}&board=${board}`),
    staleTime: 10 * 60_000,
  })

export const preflopGamesQuery = queryOptions({
  queryKey: ['preflop'],
  queryFn: () => getJson<PreflopGame[]>('/api/preflop'),
})

export const preflopQuery = (game: string) =>
  queryOptions({
    queryKey: ['preflop', game],
    queryFn: () => getJson<PreflopRecord>(`/api/preflop?game=${game}`),
    staleTime: 10 * 60_000,
  })

export const handsQuery = queryOptions({
  queryKey: ['hands'],
  queryFn: () => getJson<HandsReport>('/api/hands'),
})

export function uploadHands(file: File) {
  return getJson<{ hands: number }>(`/api/hands/upload?name=${encodeURIComponent(file.name)}`, {
    method: 'POST',
    body: file,
  })
}
