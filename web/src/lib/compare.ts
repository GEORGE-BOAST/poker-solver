// Readings from another solver, typed in by hand and set beside ours. Kept in this browser only.
import { useSyncExternalStore } from 'react'
import { rangeSummary } from './poker'
import type { TreeNode } from './types'

export interface Comparison {
  key: string // spot | board | path
  spotId: string
  spot: string
  board: string
  path: string
  line: string
  source: string
  rows: { label: string; ours: number; theirs: number }[] // shares of the range, 0 to 1
  at: number
}

const KEY = 'poker_compare_v1'
const listeners = new Set<() => void>()

function read(): Comparison[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}
let current = read()

function write(next: Comparison[]) {
  current = next
  localStorage.setItem(KEY, JSON.stringify(next))
  listeners.forEach((l) => l())
}

export const saveComparison = (c: Comparison) => write([c, ...current.filter((x) => x.key !== c.key)])
export const removeComparison = (key: string) => write(current.filter((x) => x.key !== key))

export function useComparisons(): Comparison[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}

const GROUP: Record<string, string> = { fold: 'Fold', check: 'Check', call: 'Call' }

/**
 * Our range-wide frequencies with every bet or raise size added together: two solvers rarely
 * offer the same sizes, so "how often does it bet at all" is the number that can be compared.
 */
export function groupedFrequencies(node: TreeNode): { label: string; ours: number }[] {
  const { freq } = rangeSummary(node)
  const rows: { label: string; ours: number }[] = []
  node.actions.forEach((a, i) => {
    const label = GROUP[a.kind] ?? (node.actions.some((x) => x.kind === 'call') ? 'Raise (any size)' : 'Bet (any size)')
    const row = rows.find((r) => r.label === label)
    if (row) row.ours += freq[i]
    else rows.push({ label, ours: freq[i] })
  })
  return rows
}

/** Average gap between the two solvers across the actions, in percentage points. */
export const meanGap = (c: Comparison) =>
  (c.rows.reduce((t, r) => t + Math.abs(r.ours - r.theirs), 0) / (c.rows.length || 1)) * 100
