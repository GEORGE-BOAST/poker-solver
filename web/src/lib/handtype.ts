// What a hand is on a board, in the words players use: top pair, a set, a flush draw.
// Pairs are named by what the hole cards add, so a pair that is only on the board counts as nothing.
import { cardsOf } from './poker'
import type { TreeNode } from './types'

export const MADE_TYPES = [
  'Full house or better',
  'Flush',
  'Straight',
  'Set',
  'Trips',
  'Two pair',
  'Overpair',
  'Top pair',
  'Second pair',
  'Low pair',
  'Underpair',
  'Ace high',
  'Nothing',
] as const
export const DRAW_TYPES = ['Flush draw', 'Open-ended straight draw', 'Gutshot'] as const
export const HAND_TYPES: readonly string[] = [...MADE_TYPES, ...DRAW_TYPES]
export type MadeType = (typeof MADE_TYPES)[number]
export type DrawType = (typeof DRAW_TYPES)[number]

const VALUE = '23456789TJQKA'
const value = (card: string) => VALUE.indexOf(card[0]) + 2

function hasStraight(values: Iterable<number>): boolean {
  const set = new Set(values)
  if (set.has(14)) set.add(1)
  for (let low = 1; low <= 10; low++) {
    if ([0, 1, 2, 3, 4].every((k) => set.has(low + k))) return true
  }
  return false
}

/** Ranks that would complete a straight. */
function straightOuts(values: number[]): number {
  let outs = 0
  for (let v = 2; v <= 14; v++) {
    if (!values.includes(v) && hasStraight([...values, v])) outs++
  }
  return outs
}

export function handType(combo: string, board: string): { made: MadeType; draws: DrawType[] } {
  const hole = cardsOf(combo)
  const table = cardsOf(board)
  const all = [...hole, ...table]
  const values = all.map(value)
  const [h1, h2] = hole.map(value)
  const boardValues = table.map(value)

  const count = new Map<number, number>()
  for (const v of values) count.set(v, (count.get(v) ?? 0) + 1)
  const suits = new Map<string, number>()
  for (const c of all) suits.set(c[1], (suits.get(c[1]) ?? 0) + 1)
  const groups = [...count.values()].sort((a, b) => b - a)
  const flush = [...suits.values()].some((n) => n >= 5)
  const straight = hasStraight(values)

  let made: MadeType
  if (groups[0] === 4 || (groups[0] === 3 && groups[1] >= 2)) made = 'Full house or better'
  else if (flush) made = straight && straightFlush(all) ? 'Full house or better' : 'Flush'
  else if (straight) made = 'Straight'
  else {
    const boardCount = (v: number) => boardValues.filter((b) => b === v).length
    const pocket = h1 === h2
    if (pocket && boardCount(h1) === 1) made = 'Set'
    else if (!pocket && (boardCount(h1) === 2 || boardCount(h2) === 2)) made = 'Trips'
    else if (!pocket && boardCount(h1) === 1 && boardCount(h2) === 1) made = 'Two pair'
    else {
      const ranks = [...new Set(boardValues)].sort((a, b) => b - a)
      const paired = pocket ? h1 : boardCount(h1) === 1 ? h1 : boardCount(h2) === 1 ? h2 : 0
      if (!paired) made = h1 === 14 || h2 === 14 ? 'Ace high' : 'Nothing'
      else if (pocket) made = h1 > ranks[0] ? 'Overpair' : 'Underpair'
      else made = paired === ranks[0] ? 'Top pair' : paired === ranks[1] ? 'Second pair' : 'Low pair'
    }
  }

  const draws: DrawType[] = []
  if (table.length < 5) {
    if (!flush && made !== 'Full house or better') {
      const drawing = [...suits].some(([s, n]) => n === 4 && hole.some((c) => c[1] === s))
      if (drawing) draws.push('Flush draw')
    }
    if (!straight && !flush && made !== 'Full house or better') {
      const outs = straightOuts(values)
      // Only count it when the hole cards make the draw, not the board on its own.
      if (outs > straightOuts(boardValues)) draws.push(outs >= 2 ? 'Open-ended straight draw' : 'Gutshot')
    }
  }
  return { made, draws }
}

function straightFlush(cards: string[]): boolean {
  return ['s', 'h', 'd', 'c'].some((s) => {
    const suited = cards.filter((c) => c[1] === s)
    return suited.length >= 5 && hasStraight(suited.map(value))
  })
}

export const isHandType = (combo: string, board: string, type: string) => {
  const t = handType(combo, board)
  return t.made === type || (t.draws as string[]).includes(type)
}

export interface TypeRow {
  type: string
  draw: boolean
  reach: number
  share: number // of the whole range at this decision
  strategy: number[]
  ev: number
}

/** The range at a decision split by hand type, weighted by how often each combo gets here. */
export function typeBreakdown(node: TreeNode, board: string): TypeRow[] {
  const rows = new Map<string, TypeRow>()
  let total = 0
  const add = (type: string, draw: boolean, h: TreeNode['hands'][number]) => {
    let r = rows.get(type)
    if (!r) {
      r = { type, draw, reach: 0, share: 0, strategy: node.actions.map(() => 0), ev: 0 }
      rows.set(type, r)
    }
    r.reach += h.reach
    r.ev += (h.ev ?? 0) * h.reach
    h.strategy.forEach((p, i) => (r.strategy[i] += p * h.reach))
  }
  for (const h of node.hands) {
    if (h.reach <= 0) continue
    total += h.reach
    const t = handType(h.combo, board)
    add(t.made, false, h)
    for (const d of t.draws) add(d, true, h)
  }
  return HAND_TYPES.map((t) => rows.get(t))
    .filter((r): r is TypeRow => Boolean(r) && r!.reach / (total || 1) >= 0.001)
    .map((r) => ({ ...r, share: r.reach / total, ev: r.ev / r.reach, strategy: r.strategy.map((p) => p / r.reach) }))
}
