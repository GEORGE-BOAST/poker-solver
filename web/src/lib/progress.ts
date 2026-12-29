// Drill progress, kept in this browser only.
import { useSyncExternalStore } from 'react'

export interface Mistake {
  spot: string
  spotId: string
  board: string
  path: string
  hand: string
  line: string
  chose: string
  best: string
  lossPct: number
  at: number
}

export interface Stat {
  n: number
  lossPct: number // summed; divide by n
  bad: number
}

/** A hand answered badly, waiting to be asked again. */
export interface Review {
  spotId: string
  board: string // the flop
  path: string
  hand: string
  due: number // comes back once this many hands have been answered in total
  gap: number // hands to wait after the next good answer
}

export interface Progress {
  stats: Record<string, Stat> // by spot id
  groups: Record<string, Stat> // by "street:1", "type:Top pair", "facing:bet"
  mistakes: Mistake[]
  off: string[] // spot ids switched off in the trainer
  review: Review[]
  asked: number // hands answered in total
}

export const FIRST_GAP = 4
const LAST_GAP = 40

export const addTo = (s: Stat | undefined, lossPct: number, bad: boolean): Stat => ({
  n: (s?.n ?? 0) + 1,
  lossPct: (s?.lossPct ?? 0) + lossPct,
  bad: (s?.bad ?? 0) + (bad ? 1 : 0),
})

const same = (a: Omit<Review, 'due' | 'gap'>, b: Omit<Review, 'due' | 'gap'>) =>
  a.spotId === b.spotId && a.board === b.board && a.path === b.path && a.hand === b.hand

/**
 * The review list after an answer. A mistake comes back after a few hands; each good answer
 * triples the wait, and after three in a row the hand is dropped.
 */
export function reviewAfter(list: Review[], item: Omit<Review, 'due' | 'gap'>, grade: 'good' | 'ok' | 'bad', asked: number): Review[] {
  const was = list.find((r) => same(r, item))
  const rest = list.filter((r) => !same(r, item))
  if (grade === 'bad') return [...rest, { ...item, gap: FIRST_GAP, due: asked + FIRST_GAP }]
  if (!was) return list
  if (grade === 'ok') return [...rest, { ...was, due: asked + was.gap }]
  const gap = was.gap * 3
  return gap > LAST_GAP ? rest : [...rest, { ...was, gap, due: asked + gap }]
}

export const dueReviews = (p: Progress) => p.review.filter((r) => r.due <= p.asked).sort((a, b) => a.due - b.due)

// Keeps the project's old name: renaming it would lose everyone's saved progress.
const KEY = 'poker_study_v1'
const empty: Progress = { stats: {}, groups: {}, mistakes: [], off: [], review: [], asked: 0 }
const listeners = new Set<() => void>()

function read(): Progress {
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return empty
  }
}
let current = read()

export function updateProgress(change: (p: Progress) => Progress) {
  current = change(current)
  localStorage.setItem(KEY, JSON.stringify(current))
  listeners.forEach((l) => l())
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}

export const getProgress = () => current
